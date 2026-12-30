// The dialog that creates a project from a template, or imports one from files, git, a folder or the code of an app.

import { type ProjectInfo, type ProjectTemplate, setProjectLook } from "../../api/projects.ts";
import type { Look } from "../../core/components/looks.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { DIALOG_STATUS } from "../../ui/classes.ts";
import { createDialog } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, type Glyph } from "../../ui/glyphs.ts";
import { lookSelect } from "../../ui/look-select.ts";
import type { ProjectsContext } from "./context.ts";
import { wizardField } from "./wizard-fields.ts";
import { type Choices, PAGES, type WizardMode, type WizardPage } from "./wizard-pages.ts";

export interface WizardHooks {
  templates(): ProjectTemplate[];
  /** A project was made for the code of an app. */
  connected(project: string): void;
}

export interface Wizard {
  /** Opens the dialog, with files to import when they were dropped somewhere. */
  open(mode?: WizardMode, files?: File[]): void;
}

/** Where a project can come from. */
const SOURCES: Array<{ id: Exclude<WizardMode, "new">; label(): string; hint(): string; icon: Glyph; submit(): string }> = [
  { id: "files", label: m.project_wizard_files, hint: m.project_wizard_files_hint, icon: "upload", submit: m.project_wizard_import_files },
  { id: "git", label: () => "Git", hint: m.project_wizard_git_hint, icon: "git", submit: m.project_wizard_clone },
  { id: "folder", label: m.project_wizard_folder_source, hint: m.project_wizard_hint_folder, icon: "folder", submit: m.project_wizard_import },
  { id: "codebase", label: m.project_wizard_codebase, hint: m.project_wizard_codebase_hint, icon: "code", submit: m.project_wizard_connect },
];

const SOURCE =
  "grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-2 py-2.25 px-2.5 border border-base-300 rounded-lg bg-base-100 text-base-content text-left [&_strong]:text-base [&_strong]:font-semibold [&_span]:col-span-full [&_span]:mt-0.75 [&_span]:text-muted [&_span]:text-xs [&_span]:leading-[1.35] [&_.glyph]:text-muted hover:border-line-strong hover:bg-base-200 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:[&_strong]:text-primary aria-pressed:[&_.glyph]:text-primary aria-pressed:[&_span]:text-base-content";
const BODY =
  "flex flex-col gap-2.5 min-h-47.5 motion-safe:[&>*]:[transition:opacity_0.16s_ease-out,translate_0.18s_var(--ease-out)] motion-safe:starting:[&>*]:opacity-0 motion-safe:starting:[&>*]:[translate:0_4px]";
const MORE =
  "wizard-more text-sm [&>summary]:w-fit [&>summary]:py-1 [&>summary]:px-0 [&>summary]:text-muted [&>summary]:cursor-pointer [&>summary]:hover:text-base-content";

/** The buttons to choose where a project comes from. */
function sourceButtons(choose: (mode: WizardMode) => void): HTMLElement {
  const group = el("div", "grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2 mb-3.5");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", m.project_wizard_from());
  for (const { id, label, hint, icon } of SOURCES) {
    const source = button(SOURCE, "", () => choose(id));
    source.append(glyph(icon), el("strong", "", label()), el("span", "", hint()));
    source.dataset.mode = id;
    group.append(source);
  }
  return group;
}

const newChoices = (named: () => void): Choices => ({
  template: "blank",
  starter: "",
  browser: null,
  picker: null,
  typedName: "",
  suggestedName: "",
  suggest: () => {},
  named,
});

export function createWizard(context: ProjectsContext, { templates, connected }: WizardHooks): Wizard {
  const { request, hooks, reload, openFile, isTaken } = context;
  let close: (() => void) | null = null;

  /** Opens the first design of a new project. */
  const openProject = async (project: ProjectInfo, mode: WizardMode): Promise<void> => {
    if (mode === "codebase") connected(project.name);
    await reload();
    const first = project.files[0];
    if (first) await openFile(project.name, first.path);
    else if (mode !== "codebase") hooks.toast(m.project_wizard_no_designs({ project: project.name }));
  };

  const open = (initial: WizardMode = "new", files: File[] = []): void => {
    close?.();
    let mode = initial;
    let isBusy = false;
    let look: Look | null = null;
    let page: WizardPage;
    const isImport = initial !== "new";

    const checkName = (): void => {
      if (!page?.name.isConnected) return;
      const taken = isTaken(page.name.value);
      say(status, taken ? m.project_wizard_name_taken() : "", taken ? "warning" : null);
    };
    const choices = newChoices(checkName);

    const sources = sourceButtons((id) => {
      if (isBusy || mode === id) return;
      mode = id;
      draw();
      page.focus();
    });
    const body = el("div", BODY);
    const status = el("span", DIALOG_STATUS);
    const submit = el("button", "btn btn-primary btn-sm");
    submit.type = "submit";
    const dialog = createDialog({
      title: isImport ? m.project_wizard_import_title() : m.project_wizard_new(),
      size: "large",
      className: "wizard",
      onClose: () => (close = null),
      onSubmit: () => {
        if (!isBusy) void create();
      },
    });
    dialog.body.append(...(isImport ? [sources] : []), body);
    dialog.foot.append(status, submit);

    const lookField = (): HTMLElement =>
      wizardField(
        m.projects_look(),
        lookSelect(look, (chosen) => (look = chosen), m.projects_look_unset()),
      );

    const draw = (): void => {
      for (const source of sources.querySelectorAll("button")) source.setAttribute("aria-pressed", String(source.dataset.mode === mode));
      submit.textContent = SOURCES.find(({ id }) => id === mode)?.submit() ?? m.project_wizard_create();
      say(status, "");
      page = PAGES[mode](request, templates(), choices);
      const more = el("details", MORE);
      more.append(el("summary", "", m.project_wizard_more()), ...(page.more ?? []), lookField());
      body.replaceChildren(...page.fields, more);
      page.name.addEventListener("input", checkName);
      checkName();
    };

    const setBusy = (isOn: boolean): void => {
      isBusy = isOn;
      submit.disabled = isOn;
      dialog.setLocked(isOn);
    };

    const create = async (): Promise<void> => {
      setBusy(true);
      say(status, "");
      try {
        const project = await page.submit((text) => say(status, text, "busy"));
        if (look) await setProjectLook(project.name, look, request);
        hooks.toast(m.project_wizard_created({ project: project.name }), "success");
        close?.();
        await openProject(project, mode);
      } catch (cause) {
        say(status, errorMessage(cause), "error");
        setBusy(false);
      }
    };

    draw();
    dialog.open();
    page!.focus();
    close = dialog.close;
    if (files.length > 0) void choices.picker?.add(files);
  };

  return { open };
}
