// Which component library the design is shown as: the choice of its project,
// else the framework of the project, else the last choice in this browser.

import { isFramework, type Framework } from "../../core/components/components.ts";
import { isLook, type Look } from "../../core/components/looks.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { ProjectInfo } from "../../api/projects.ts";
import { readLocal, writeLocal } from "../base/storage.ts";
import type { Views } from "../shell/views.ts";

const LOOK_KEY = "slate.look";

export interface Looks {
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
    const isNew = editor.look !== look;
    editor.look = look;
    views.lookChanged();
    if (isNew) editor.emit();
  };

  const setGeneral = (look: Look): void => {
    writeLocal(LOOK_KEY, look);
    if (!wanted()) show(look);
  };

  editor.look = general();
  show(editor.look);

  return {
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
