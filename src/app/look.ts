// Which component library the design is shown as: the choice of its project,
// else the framework of the project, else the last choice in this browser.

import { isFramework, type Framework } from "../core/components.ts";
import { isLook, LOOKS, type Look } from "../core/looks.ts";
import type { Editor } from "../core/state.ts";
import type { ProjectInfo } from "../api/projects.ts";
import { $ } from "./page.ts";
import { readLocal, writeLocal } from "./storage.ts";
import type { Views } from "./views.ts";

const LOOK_KEY = "slate.look";

export interface Looks {
  /** Switches the look. In a project that has its own, this lasts until a design is opened again. */
  choose(look: Look): void;
  /** The look of designs whose project has none. */
  general(): Look;
  setGeneral(look: Look): void;
  /** The look chosen for the project of the open design. */
  ofProject(): Look | null;
  setOfProject(look: Look | null): void;
  /** Takes over the frameworks of all projects. */
  setFrameworks(projects: readonly ProjectInfo[]): void;
  /** The framework of the open project, or the last chosen look for other designs. */
  framework(): Framework;
}

export function createLooks(editor: Editor, views: Views): Looks {
  const select = $<HTMLSelectElement>("#preview-look");
  const frameworks = new Map<string, Framework>();
  let projectLook: Look | null = null;

  const general = (): Look => {
    const stored = readLocal(LOOK_KEY);
    return isLook(stored) ? stored : "design";
  };

  const wanted = (): Look | null => {
    const project = editor.file?.project;
    return projectLook ?? (project ? frameworks.get(project) : undefined) ?? null;
  };

  /** Shows components as a UI library draws them; the document stays as designed. */
  const show = (look: Look): void => {
    select.value = look;
    const isNew = editor.look !== look;
    editor.look = look;
    views.lookChanged();
    if (isNew) editor.emit();
  };

  const setGeneral = (look: Look): void => {
    writeLocal(LOOK_KEY, look);
    if (!wanted()) show(look);
  };

  const choose = (look: Look): void => (wanted() ? show(look) : setGeneral(look));

  select.append(...LOOKS.map((look) => new Option(look.label, look.id)));
  select.addEventListener("change", () => choose(select.value as Look));
  editor.look = general();
  show(editor.look);

  return {
    choose,
    general,
    setGeneral,
    ofProject: () => projectLook,
    setOfProject(look) {
      projectLook = look;
      show(wanted() ?? general());
    },
    setFrameworks(projects) {
      const before = wanted();
      frameworks.clear();
      for (const project of projects) if (project.framework) frameworks.set(project.name, project.framework);
      const now = wanted();
      if (now !== before) show(now ?? general());
    },
    framework() {
      const project = editor.file?.project;
      if (project) return frameworks.get(project) ?? "mui";
      return isFramework(editor.look) ? editor.look : "mui";
    },
  };
}
