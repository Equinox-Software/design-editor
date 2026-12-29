// Creates a project from a template, or imports one from files, git, a folder
// or the code of an app.

import { createProject, importProject, type NewDesign, type ProjectInfo, type ProjectTemplate, setProjectLook } from "../../api/projects.ts";
import type { Look } from "../../core/looks.ts";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { lookSelect } from "../../ui/look-select.ts";
import type { ProjectsContext } from "./context.ts";
import { createFilePicker, type FilePicker } from "./design-files.ts";
import { designLabel } from "./project-actions.ts";
import { createFolderBrowser, type FolderBrowser } from "./folder-browser.ts";
import { repoNameFromUrl } from "../../shared/git-hosts.ts";
import { glyph, type Glyph, glyphButton } from "../../ui/glyphs.ts";
import { removeAfterExit } from "../../ui/leave.ts";

export type WizardMode = "new" | "files" | "git" | "folder" | "codebase";

export interface WizardHooks {
  templates(): ProjectTemplate[];
  /** A project was made for the code of an app. */
  connected(project: string): void;
}

export interface Wizard {
  /** Opens the dialog, with files to import when they were dropped somewhere. */
  open(mode?: WizardMode, files?: File[]): void;
}

const NEW = { title: "New project", submit: "Create project" };

/** Where a project can come from. */
const SOURCES: Array<{ id: Exclude<WizardMode, "new">; label: string; hint: string; icon: Glyph; submit: string }> = [
  { id: "files", label: "Files", hint: "Designs and form JSON", icon: "upload", submit: "Import files" },
  { id: "git", label: "Git", hint: "Clone a repository", icon: "git", submit: "Clone project" },
  { id: "folder", label: "Folder", hint: "Copy it into the workspace", icon: "folder", submit: "Import folder" },
  { id: "codebase", label: "App code", hint: "Design with its screens", icon: "code", submit: "Connect code" },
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
  /** Fields most people leave as they are. */
  more?: HTMLElement[];
  name: HTMLInputElement;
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

/** A name that follows what is chosen, until somebody types one. */
function followingName(id: string, choices: Choices): { name: HTMLInputElement; suggest(value: string): void } {
  const name = nameInput(id, choices.typedName || choices.suggestedName);
  name.addEventListener("input", () => (choices.typedName = name.value));
  return {
    name,
    suggest(value) {
      choices.suggestedName = value;
      if (choices.typedName) return;
      name.value = value;
      choices.named();
    },
  };
}

export function createWizard(context: ProjectsContext, { templates, connected }: WizardHooks): Wizard {
  const { request, hooks, reload, openFile, isTaken } = context;
  let close: (() => void) | null = null;

  const open = (initial: WizardMode = "new", files: File[] = []): void => {
    close?.();
    let mode = initial;
    let isBusy = false;
    let look: Look | null = null;
    let page: Page | undefined;
    const choices: Choices = {
      template: "blank",
      starter: "",
      browser: null,
      picker: null,
      typedName: "",
      suggestedName: "",
      suggest: () => {},
      named: () => checkName(),
    };
    const isImport = initial !== "new";
    const title = isImport ? "Import a project" : NEW.title;

    const head = el("header", "wizard-head");
    const cross = glyphButton("btn btn-ghost btn-sm", "close", "Close", "Close", () => close?.());
    cross.setAttribute("aria-label", "Close");
    head.append(el("h2", "wizard-title", title), cross);

    const modes = el("div", "wizard-sources");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", "Import from");
    for (const { id, label, hint, icon } of isImport ? SOURCES : []) {
      const choose = button("source-card", "", () => {
        if (isBusy || mode === id) return;
        mode = id;
        draw();
      });
      choose.append(glyph(icon), el("strong", "", label), el("span", "", hint));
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
    dialog.setAttribute("aria-label", title);
    dialog.append(head, ...(isImport ? [modes] : []), body, foot);

    const draw = (): void => {
      for (const choose of modes.querySelectorAll("button")) {
        choose.setAttribute("aria-pressed", String(choose.dataset.mode === mode));
        choose.disabled = isBusy;
      }
      submit.textContent = SOURCES.find(({ id }) => id === mode)?.submit ?? NEW.submit;
      say(status, "");
      page = PAGES[mode](request, templates(), choices);
      const more = el("details", "wizard-more");
      const lookField = field(
        "Look",
        lookSelect(look, (chosen) => (look = chosen)),
      );
      more.append(el("summary", "", "More options"), ...(page.more ?? []), lookField);
      body.replaceChildren(...page.fields, more);
      page.name.addEventListener("input", checkName);
      checkName();
      window.setTimeout(page.focus, 0);
    };

    const checkName = (): void => {
      if (!page?.name.isConnected) return;
      const taken = isTaken(page.name.value);
      say(status, taken ? "There is already a project with that name" : "", taken ? "warning" : null);
    };

    const create = async (): Promise<void> => {
      isBusy = true;
      submit.disabled = true;
      say(status, "");
      try {
        const project = await page!.submit((text) => say(status, text, "busy"));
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
    if (files.length > 0) void choices.picker?.add(files);
  };

  return { open };
}

/** What stays chosen when people switch between the modes. */
interface Choices {
  template: string;
  /** Template of the design an imported project starts with; empty for none. */
  starter: string;
  browser: FolderBrowser | null;
  picker: FilePicker | null;
  /** What somebody typed as the name; empty while the name follows what is chosen. */
  typedName: string;
  suggestedName: string;
  /** Tells the name field of the shown page what was chosen. */
  suggest(value: string): void;
  /** Called after the name was changed to what was suggested. */
  named(): void;
}

type DrawPage = (request: typeof fetch, templates: ProjectTemplate[], choices: Choices) => Page;

const PAGES: Record<WizardMode, DrawPage> = {
  new(request, known, choices) {
    const templates = known.length > 0 ? known : [BLANK];
    if (!templates.some(({ id }) => id === choices.template)) choices.template = templates[0].id;
    const name = nameInput("wizard-new-name");
    return {
      fields: [field("Project name", name), templateCards(templates, choices)],
      name,
      focus: () => name.focus(),
      submit(say) {
        say("Creating…");
        return createProject(name.value.trim(), choices.template, request);
      },
    };
  },

  files(request, _templates, choices) {
    const { name, suggest } = followingName("wizard-files-name", choices);
    choices.suggest = suggest;
    const nameAfter = ([first]: NewDesign[]): void => choices.suggest(first ? designLabel(first.path) : "");
    const picker = (choices.picker ??= createFilePicker(nameAfter));
    nameAfter(picker.designs());
    return {
      fields: [picker.element, field("Project name", name)],
      name,
      focus: () => picker.element.querySelector<HTMLButtonElement>(".drop-zone")?.focus(),
      async submit(say) {
        const designs = picker.designs();
        if (designs.length === 0) throw new Error("Choose at least one file first.");
        say("Importing…");
        return importProject({ kind: "files", name: name.value.trim(), designs }, request);
      },
    };
  },

  git(request, templates, choices) {
    const address = textInput({ id: "wizard-git-url", placeholder: "https://github.com/owner/repo.git" });
    const { name, suggest } = followingName("wizard-git-name", choices);
    suggest("");
    address.addEventListener("input", () => suggest(repoNameFromUrl(address.value)));
    return {
      fields: [
        field("Repository address", address),
        el("p", "wizard-hint", "HTTPS, SSH or a folder on this computer. Git signs in the way it does in a terminal."),
        field("Project name", name),
      ],
      more: starterField(templates, choices),
      name,
      focus: () => address.focus(),
      async submit(say) {
        const url = address.value.trim();
        if (!url) throw new Error("Paste the address of a repository first.");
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
      ],
      more: [field("Address of the running web app", live)],
      name,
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
      fields: [el("p", "wizard-hint", "Copies a folder of designs into the workspace."), browser.element, field("Project name", name)],
      more: starterField(templates, choices),
      name,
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
  const { name, suggest } = followingName("wizard-folder-name", choices);
  choices.suggest = suggest;
  const browser = (choices.browser ??= createFolderBrowser(request, "", (path) => choices.suggest(folderName(path))));
  suggest(folderName(browser.path() ?? ""));
  return {
    browser,
    name,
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
  return [field("Starter design", select)];
}
