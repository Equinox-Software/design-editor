// Opens the designs of projects in place of the current one, which is not lost without asking.

import type { Editor } from "../../core/editing/state.ts";
import { loadExampleProject } from "../../features/projects/example.ts";
import type { FileSession } from "../../features/projects/file-session.ts";
import { welcomeDoc } from "../../features/projects/welcome.ts";
import { errorMessage } from "../../shared/text.ts";
import { ask } from "../../ui/dialog.ts";
import { m } from "../base/i18n.ts";
import { toast } from "../base/toast.ts";

export interface Opening {
  /** Asks about unsaved changes before another design takes the place of this one. */
  mayLeave(): Promise<boolean>;
  openFile(project: string, path: string, text: string, version: string | null): Promise<void>;
  /** Opens the example project for the introduction; false when the current design stays. */
  openExample(): Promise<boolean>;
}

/** `showDesign` puts the whole design in front of the user. */
export function createOpening(editor: Editor, session: FileSession, showDesign: () => void): Opening {
  const mayLeave = async (): Promise<boolean> => {
    if (!session.isDirty()) return true;
    const answer = await ask(m.app_leave_ask(), m.app_leave_text({ path: editor.file!.path }), [
      { id: "discard", label: m.app_leave_discard(), kind: "danger" },
      { id: "save", label: m.app_leave_save(), kind: "primary" },
    ]);
    return answer === "discard" || (answer === "save" && (await session.save()));
  };

  const tryOpen = async (project: string, path: string, text: string, version: string | null): Promise<boolean> => {
    try {
      await session.opened(project, path, text, version);
      showDesign();
      return true;
    } catch (error) {
      toast(m.app_file_not_opened({ name: `${project}/${path}`, error: errorMessage(error) }), "error");
      return false;
    }
  };

  return {
    mayLeave,
    async openFile(project, path, text, version) {
      if (!(await mayLeave()) || !(await tryOpen(project, path, text, version))) return;
      const warning = editor.doc.library?.errors?.[0];
      const name = `${project}/${path}`;
      if (warning) toast(m.app_opened_warning({ name, warning }), "warning");
      else toast(m.toast_opened_file({ name }));
    },
    async openExample() {
      if (!(await mayLeave())) return false;
      const example = await loadExampleProject();
      if (example && (await tryOpen(example.project, example.path, example.text, example.version))) return true;
      const doc = welcomeDoc();
      if (editor.file || editor.doc.name !== doc.name) editor.replaceDoc(doc, { file: null, label: m.tour_example_label() });
      showDesign();
      return true;
    },
  };
}
