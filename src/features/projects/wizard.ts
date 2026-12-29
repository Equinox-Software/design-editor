// Creates a project from a template, or imports one from git, a folder of
// designs or the code of an app.

import { createProject, importProject, type ProjectInfo, type ProjectTemplate, setProjectLook } from "../../api/projects.ts";
import type { Look } from "../../core/looks.ts";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { lookSelect } from "../../ui/look-select.ts";
import type { ProjectsContext } from "./context.ts";
import { createFolderBrowser, type FolderBrowser } from "./folder-browser.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { removeAfterExit } from "../../ui/leave.ts";

export type WizardMode = "new" | "codebase" | "git" | "folder";

export interface WizardHooks {
  templates(): ProjectTemplate[];
  /** A project was made for the code of an app. */
  connected(project: string): void;
}

export interface Wizard {
  open(mode?: WizardMode): void;
}

const MODES: Array<{ id: WizardMode; label: string; submit: string }> = [
  { id: "new", label: "New project", submit: "Create project" },
  { id: "codebase", label: "From code", submit: "Connect code" },
  { id: "git", label: "From git", submit: "Clone project" },
  { id: "folder", label: "Copy folder", submit: "Import folder" },
];

const BLANK: ProjectTemplate = { id: "blank", label: "Blank design", description: "", category: "starter" };

interface TemplateCategory {
  id: string;
  label: string;
  icon: string;
}

const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  { id: "starter", label: "Start from scratch", icon: "M8 3v10M3 8h10" },
  { id: "mobile", label: "Mobile app", icon: "M5 2.5h6v11H5zM7 11.5h2" },
  { id: "dashboard", label: "Dashboard", icon: "M3 12.5V8M8 12.5V4M13 12.5V6" },
  { id: "settings", label: "Settings page", icon: "M3 5h10M3 11h10M6 3v4M10 9v4" },
  { id: "form", label: "Form flow", icon: "M3 4h10M3 8h10M3 12h6" },
  { id: "desktop", label: "Desktop app", icon: "M2.5 3.5h11v7h-11zM6 13h4M8 10.5V13" },
  { id: "reference", label: "Reference", icon: "M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" },
  { id: "custom", label: "Your templates", icon: "M2.5 5V3.5h4l1.2 1.5h5.8V12h-11z" },
  { id: "other", label: "More templates", icon: "M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" },
];

const CATEGORY = new Map(TEMPLATE_CATEGORIES.map((category) => [category.id, category]));
const KNOWN_CATEGORIES: Record<string, string> = {
  blank: "starter",
  moonbox: "mobile",
  "shop-flow": "mobile",
  reisetipps: "mobile",
  dashboard: "dashboard",
  "settings-page": "settings",
  "search-form": "form",
  "egui-app": "desktop",
  "icon-sheet": "reference",
};

function categoryOf(template: ProjectTemplate): TemplateCategory {
  const id = template.category ?? KNOWN_CATEGORIES[template.id] ?? "other";
  return CATEGORY.get(id) ?? CATEGORY.get("other")!;
}

function groupTemplates(templates: ProjectTemplate[]): Array<{ category: TemplateCategory; items: ProjectTemplate[] }> {
  const grouped = new Map<string, ProjectTemplate[]>();
  for (const template of templates) {
    const category = categoryOf(template);
    const list = grouped.get(category.id);
    if (list) list.push(template);
    else grouped.set(category.id, [template]);
  }
  return TEMPLATE_CATEGORIES.filter((category) => grouped.has(category.id)).map((category) => ({
    category,
    items: grouped.get(category.id)!,
  }));
}

function templateIcon(category: TemplateCategory): HTMLElement {
  const mark = el("span", "template-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = `<svg viewBox="0 0 16 16"><path d="${category.icon}"/></svg>`;
  return mark;
}

/** The input fields of one mode, and what it does with them. */
interface Page {
  fields: HTMLElement[];
  focus(): void;
  submit(say: (text: string) => void): Promise<ProjectInfo>;
}

const folderName = (path: string): string => path.split(/[/\\]/).filter(Boolean).pop() ?? "";

function field(label: string, control: HTMLElement): HTMLElement {
  const wrap = el("label", "wizard-field");
  wrap.append(el("span", "wizard-label", label), control);
  return wrap;
}

function textInput(settings: { id?: string; name?: string; value?: string; placeholder: string }): HTMLInputElement {
  return Object.assign(el("input", "input wizard-input"), { spellcheck: false, ...settings });
}

const nameInput = (id: string, value = "", placeholder = "Project name"): HTMLInputElement => textInput({ id, name: "name", value, placeholder });

export function createWizard(context: ProjectsContext, { templates, connected }: WizardHooks): Wizard {
  const { request, hooks, reload, openFile } = context;
  let close: (() => void) | null = null;

  const open = (initial: WizardMode = "new"): void => {
    close?.();
    let mode = initial;
    let isBusy = false;
    let look: Look | null = null;
    let page: Page;
    const choices: Choices = { template: "blank", starter: "", browser: null };

    const head = el("header", "wizard-head");
    const cross = glyphButton("btn btn-ghost btn-sm", "close", "Close", "Close", () => close?.());
    cross.setAttribute("aria-label", "Close");
    head.append(el("h2", "wizard-title", "Project"), cross);

    const modes = el("div", "wizard-modes seg");
    for (const { id, label } of MODES) {
      const choose = button("seg-btn", label, () => {
        if (isBusy || mode === id) return;
        mode = id;
        draw();
      });
      choose.dataset.mode = id;
      modes.append(choose);
    }

    const body = el("div", "wizard-body");
    const status = el("span", "wizard-status");
    const submit = el("button", "btn btn-primary btn-sm", "Create project");
    submit.type = "submit";
    const foot = el("footer", "wizard-foot");
    foot.append(
      status,
      button("btn btn-outline btn-sm", "Cancel", () => close?.()),
      submit,
    );

    const dialog = el("form", "wizard");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "Project wizard");
    dialog.append(head, modes, body, foot);

    const draw = (): void => {
      for (const choose of modes.querySelectorAll("button")) {
        choose.classList.toggle("active", choose.dataset.mode === mode);
        choose.disabled = isBusy;
      }
      submit.textContent = MODES.find(({ id }) => id === mode)!.submit;
      page = PAGES[mode](request, templates(), choices);
      body.replaceChildren(
        ...page.fields,
        field(
          "Look (optional)",
          lookSelect(look, (chosen) => (look = chosen)),
        ),
      );
      window.setTimeout(page.focus, 0);
    };

    const create = async (): Promise<void> => {
      isBusy = true;
      submit.disabled = true;
      say(status, "");
      try {
        const project = await page.submit((text) => say(status, text, "busy"));
        if (look) await setProjectLook(project.name, look, request);
        hooks.toast(`Created ${project.name}`, "success");
        close?.();
        if (mode === "codebase") connected(project.name);
        await reload();
        const first = project.files[0];
        if (first) await openFile(project.name, first.path);
        else if (mode !== "codebase") hooks.toast(`"${project.name}" has no .slate designs yet`);
      } catch (cause) {
        say(status, errorMessage(cause), "error");
        isBusy = false;
        submit.disabled = false;
      }
    };
    dialog.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!isBusy) void create();
    });

    const backdrop = el("div", "wizard-backdrop");
    backdrop.append(dialog);
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop && !isBusy) close?.();
    });
    backdrop.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !isBusy) close?.();
    });
    document.body.append(backdrop);
    close = () => {
      backdrop.classList.add("hidden");
      removeAfterExit(backdrop);
      close = null;
    };
    draw();
  };

  return { open };
}

/** What stays chosen when people switch between the modes. */
interface Choices {
  template: string;
  /** Template of the design an imported project starts with; empty for none. */
  starter: string;
  browser: FolderBrowser | null;
}

type DrawPage = (request: typeof fetch, templates: ProjectTemplate[], choices: Choices) => Page;

const PAGES: Record<WizardMode, DrawPage> = {
  new(request, known, choices) {
    const templates = known.length > 0 ? known : [BLANK];
    if (!templates.some(({ id }) => id === choices.template)) choices.template = templates[0].id;
    const name = nameInput("wizard-new-name");
    return {
      fields: [field("Project name", name), templateCards(templates, choices)],
      focus: () => name.focus(),
      submit(say) {
        say("Creating…");
        return createProject(name.value.trim(), choices.template, request);
      },
    };
  },

  git(request, templates, choices) {
    const address = textInput({ id: "wizard-git-url", placeholder: "https://github.com/owner/repo.git" });
    const name = nameInput("", "", "Optional - the repository's name");
    return {
      fields: [field("Repository URL", address), field("Project name", name), ...starterField(templates, choices)],
      focus: () => address.focus(),
      async submit(say) {
        const url = address.value.trim();
        if (!url) throw new Error("Paste a repository URL first.");
        say("Cloning…");
        return importProject({ kind: "git", url, name: name.value.trim() || undefined, template: choices.starter || undefined }, request);
      },
    };
  },

  codebase(request, _templates, choices) {
    const { browser, name, focus } = folderFields(request, choices);
    const live = textInput({ id: "wizard-live-url", placeholder: "http://localhost:3000" });
    return {
      fields: [
        el(
          "p",
          "wizard-hint",
          "Pick the folder of an app. Nothing in it is copied or changed: Slate reads its screens (Java pages and JSONForms) and keeps the designs in a workspace of its own.",
        ),
        browser.element,
        field("Project name", name),
        field("Address of the running web app (optional)", live),
      ],
      focus,
      async submit(say) {
        const path = pickedPath(browser);
        say("Connecting…");
        return importProject({ kind: "codebase", path, name: name.value.trim() || undefined, liveUrl: live.value.trim() || undefined }, request);
      },
    };
  },

  folder(request, templates, choices) {
    const { browser, name, focus } = folderFields(request, choices);
    return {
      fields: [
        el("p", "wizard-hint", "Copies a folder of designs into the workspace."),
        browser.element,
        field("Project name", name),
        ...starterField(templates, choices),
      ],
      focus,
      async submit(say) {
        const path = pickedPath(browser);
        say("Copying…");
        return importProject({ kind: "folder", path, name: name.value.trim() || undefined, template: choices.starter || undefined }, request);
      },
    };
  },
};

function pickedPath(browser: FolderBrowser): string {
  const path = browser.path();
  if (!path) throw new Error("Pick a folder first.");
  return path;
}

/** The folder to take, and a name that follows it. */
function folderFields(request: typeof fetch, choices: Choices): { browser: FolderBrowser; name: HTMLInputElement; focus(): void } {
  const browser = (choices.browser ??= createFolderBrowser(request, "", (path) => {
    const input = browser.element.parentElement?.querySelector<HTMLInputElement>("#wizard-folder-name");
    if (input) input.value = folderName(path);
  }));
  return {
    browser,
    name: nameInput("wizard-folder-name", folderName(browser.path() ?? "")),
    focus: () => browser.element.querySelector<HTMLButtonElement>(".folder-row")?.focus(),
  };
}

function templateCards(templates: ProjectTemplate[], choices: Choices): HTMLElement {
  const wrap = el("div", "wizard-field template-gallery");
  wrap.append(el("span", "wizard-label", "Starter template"));
  const searchRow = el("div", "template-search-row");
  const search = el("input", "input input-sm template-search");
  search.type = "search";
  search.placeholder = "Search templates";
  search.spellcheck = false;
  search.setAttribute("aria-label", "Search templates");
  const count = el("span", "template-count");
  searchRow.append(search, count);

  const gallery = el("div", "template-gallery-groups");
  gallery.id = "wizard-template";
  gallery.setAttribute("role", "radiogroup");
  gallery.setAttribute("aria-label", "Starter template");
  const entries: HTMLElement[] = [];
  const showChosen = (): void => {
    for (const card of gallery.querySelectorAll<HTMLElement>(".template-card"))
      card.setAttribute("aria-checked", String(card.dataset.template === choices.template));
  };
  for (const { category, items } of groupTemplates(templates)) {
    const section = el("section", "template-group");
    section.dataset.category = category.id;
    const heading = el("h4", "template-group-title");
    heading.append(templateIcon(category), el("span", "", category.label));
    const grid = el("div", "template-grid");
    for (const { id, label, description } of items) {
      const card = button("template-card", "", () => {
        choices.template = id;
        showChosen();
      });
      card.dataset.template = id;
      card.dataset.category = category.id;
      card.dataset.search = `${label} ${description ?? ""} ${category.label}`.toLowerCase();
      card.setAttribute("role", "radio");
      card.append(templateIcon(category), el("span", "template-label", label));
      if (description) card.append(el("span", "template-desc", description));
      entries.push(card);
      grid.append(card);
    }
    section.append(heading, grid);
    gallery.append(section);
  }
  const empty = el("p", "empty-note template-empty hidden", "No template matches that search.");
  const applyFilter = (): void => {
    const query = search.value.trim().toLowerCase();
    let shown = 0;
    for (const section of gallery.querySelectorAll<HTMLElement>(".template-group")) {
      let groupShown = 0;
      for (const card of section.querySelectorAll<HTMLElement>(".template-card")) {
        const match = !query || (card.dataset.search ?? "").includes(query);
        card.classList.toggle("hidden", !match);
        if (match) groupShown += 1;
      }
      section.classList.toggle("hidden", groupShown === 0);
      shown += groupShown;
    }
    empty.classList.toggle("hidden", shown > 0);
    count.textContent = query ? `${shown} of ${templates.length}` : `${templates.length} ${templates.length === 1 ? "template" : "templates"}`;
  };
  search.addEventListener("input", applyFilter);
  showChosen();
  applyFilter();
  wrap.append(searchRow, gallery, empty);
  return wrap;
}

/** An imported project can start with a design from a template too. */
function starterField(templates: ProjectTemplate[], choices: Choices): HTMLElement[] {
  if (templates.length === 0) return [];
  const select = el("select", "select wizard-input");
  select.id = "wizard-import-template";
  const none = el("option", "", "No starter design");
  none.value = "";
  select.append(none);
  for (const { category, items } of groupTemplates(templates)) {
    const group = el("optgroup") as HTMLOptGroupElement;
    group.label = category.label;
    for (const { id, label } of items) {
      const option = el("option", "", label);
      option.value = id;
      group.append(option);
    }
    select.append(group);
  }
  select.value = choices.starter;
  select.addEventListener("change", () => (choices.starter = select.value));
  return [field("Starter design (optional)", select)];
}
