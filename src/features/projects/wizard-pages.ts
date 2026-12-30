// What the dialog for projects asks for, by where the project comes from.

import { createProject, importProject, type NewDesign, type ProjectInfo, type ProjectTemplate } from "../../api/projects.ts";
import { m } from "../../paraglide/messages.js";
import { repoNameFromUrl } from "../../shared/git-hosts.ts";
import { el, option } from "../../ui/dom.ts";
import { createFilePicker, type FilePicker } from "./design-files.ts";
import { createFolderBrowser, type FolderBrowser } from "./folder-browser.ts";
import { designLabel } from "./project-actions.ts";
import { templateCards } from "./template-cards.ts";
import { groupTemplates } from "./template-categories.ts";
import { templateTexts } from "./template-texts.ts";
import { nameInput, textInput, WIZARD_INPUT, wizardField } from "./wizard-fields.ts";

export type WizardMode = "new" | "files" | "git" | "folder" | "codebase";

const BLANK: ProjectTemplate = { id: "blank", label: "", description: "", category: "starter" };
const HINT = "m-0 text-muted text-sm leading-[1.5]";

/** What stays chosen when people switch between the modes. */
export interface Choices {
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

/** The input fields of one mode, and what it does with them. */
export interface WizardPage {
  fields: HTMLElement[];
  /** Fields most people leave as they are. */
  more?: HTMLElement[];
  name: HTMLInputElement;
  focus(): void;
  submit(say: (text: string) => void): Promise<ProjectInfo>;
}

const folderName = (path: string): string => path.split(/[/\\]/).filter(Boolean).pop() ?? "";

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

function pickedPath(browser: FolderBrowser): string {
  const path = browser.path();
  if (!path) throw new Error(m.project_wizard_need_folder());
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

/** An imported project can start with a design from a template too. */
function starterField(templates: ProjectTemplate[], choices: Choices): HTMLElement[] {
  if (templates.length === 0) return [];
  const select = el("select", `select ${WIZARD_INPUT}`);
  select.id = "wizard-import-template";
  select.append(option("", m.project_wizard_no_starter()));
  for (const { category, items } of groupTemplates(templates)) {
    const group = Object.assign(el("optgroup"), { label: category.label() });
    group.append(...items.map((template) => option(template.id, templateTexts(template).label)));
    select.append(group);
  }
  select.value = choices.starter;
  select.addEventListener("change", () => (choices.starter = select.value));
  return [wizardField(m.project_wizard_starter_design(), select)];
}

type DrawPage = (request: typeof fetch, templates: ProjectTemplate[], choices: Choices) => WizardPage;

export const PAGES: Record<WizardMode, DrawPage> = {
  new(request, known, choices) {
    const templates = known.length > 0 ? known : [BLANK];
    if (!templates.some(({ id }) => id === choices.template)) choices.template = templates[0].id;
    const name = nameInput("wizard-new-name");
    return {
      fields: [wizardField(m.project_wizard_name(), name), templateCards(templates, choices.template, (id) => (choices.template = id))],
      name,
      focus: () => name.focus(),
      submit(say) {
        say(m.project_wizard_creating());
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
      fields: [picker.element, wizardField(m.project_wizard_name(), name)],
      name,
      focus: () => picker.element.querySelector<HTMLButtonElement>(".drop-zone")?.focus(),
      async submit(say) {
        const designs = picker.designs();
        if (designs.length === 0) throw new Error(m.project_wizard_need_files());
        say(m.project_wizard_importing());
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
      fields: [wizardField(m.project_wizard_address(), address), el("p", HINT, m.project_wizard_address_hint()), wizardField(m.project_wizard_name(), name)],
      more: starterField(templates, choices),
      name,
      focus: () => address.focus(),
      async submit(say) {
        const url = address.value.trim();
        if (!url) throw new Error(m.project_wizard_need_url());
        say(m.project_wizard_cloning());
        return importProject({ kind: "git", url, name: name.value.trim() || undefined, template: choices.starter || undefined }, request);
      },
    };
  },

  codebase(request, _templates, choices) {
    const { browser, name, focus } = folderFields(request, choices);
    const live = textInput({ id: "wizard-live-url", placeholder: "http://localhost:3000" });
    return {
      fields: [el("p", HINT, m.project_wizard_hint_code()), browser.element, wizardField(m.project_wizard_name(), name)],
      more: [wizardField(m.project_wizard_live_url(), live)],
      name,
      focus,
      async submit(say) {
        const path = pickedPath(browser);
        say(m.project_wizard_connecting());
        return importProject({ kind: "codebase", path, name: name.value.trim() || undefined, liveUrl: live.value.trim() || undefined }, request);
      },
    };
  },

  folder(request, templates, choices) {
    const { browser, name, focus } = folderFields(request, choices);
    return {
      fields: [browser.element, wizardField(m.project_wizard_name(), name)],
      more: starterField(templates, choices),
      name,
      focus,
      async submit(say) {
        const path = pickedPath(browser);
        say(m.project_wizard_copying());
        return importProject({ kind: "folder", path, name: name.value.trim() || undefined, template: choices.starter || undefined }, request);
      },
    };
  },
};
