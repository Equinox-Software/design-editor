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

const BLANK: ProjectTemplate = { id: "blank", label: "Blank design", description: "" };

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
  return Object.assign(el("input", "wizard-input"), { spellcheck: false, ...settings });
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
    const cross = button("icon-btn", "×", () => close?.());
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
    const submit = el("button", "primary-btn", "Create project");
    submit.type = "submit";
    const foot = el("footer", "wizard-foot");
    foot.append(
      status,
      button("ghost-btn", "Cancel", () => close?.()),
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
      backdrop.remove();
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
  const grid = el("div", "template-grid");
  grid.id = "wizard-template";
  grid.setAttribute("role", "radiogroup");
  grid.setAttribute("aria-label", "Starter template");
  const showChosen = (): void => {
    for (const card of grid.querySelectorAll<HTMLElement>(".template-card"))
      card.setAttribute("aria-checked", String(card.dataset.template === choices.template));
  };
  for (const { id, label, description } of templates) {
    const card = button("template-card", "", () => {
      choices.template = id;
      showChosen();
    });
    card.dataset.template = id;
    card.setAttribute("role", "radio");
    card.append(el("span", "template-label", label));
    if (description) card.append(el("span", "template-desc", description));
    grid.append(card);
  }
  showChosen();
  const wrap = el("div", "wizard-field");
  wrap.append(el("span", "wizard-label", "Starter template"), grid);
  return wrap;
}

/** An imported project can start with a design from a template too. */
function starterField(templates: ProjectTemplate[], choices: Choices): HTMLElement[] {
  if (templates.length === 0) return [];
  const select = el("select", "wizard-input");
  select.id = "wizard-import-template";
  for (const { id, label } of [{ id: "", label: "No starter design" }, ...templates]) {
    const option = el("option", "", label);
    option.value = id;
    select.append(option);
  }
  select.value = choices.starter;
  select.addEventListener("change", () => (choices.starter = select.value));
  return [field("Starter design (optional)", select)];
}
