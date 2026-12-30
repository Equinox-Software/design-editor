// Files of this computer: opening them, and saving designs that belong to no project.

import { isFormFile, readDesignFile } from "../../core/editing/design-file.ts";
import { serializeDesign } from "../../core/format/serialize.ts";
import { createDoc } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { FileSession } from "../../features/projects/file-session.ts";
import { openLaunchedFiles } from "../../platform/app-shell.ts";
import { keys, showsShortcuts } from "../../ui/shortcut-label.ts";
import { errorMessage } from "../../shared/text.ts";
import type { Camera } from "../shell/camera.ts";
import { downloadText } from "./downloads.ts";
import { $ } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import type { Views } from "../shell/views.ts";
import { m } from "../base/i18n.ts";
import { addScreen } from "../../core/flow/screens.ts";

export interface Files {
  /** Saves to the project the design was opened from; any other design becomes a .slate file. */
  save(): void;
  /** Asks for a file to open. */
  pick(): void;
  /** Opens a file in place of the current design. */
  open(file: File): Promise<void>;
  create(): void;
}

export function createFiles(editor: Editor, session: FileSession, camera: Camera, views: Views): Files {
  const fileInput = $<HTMLInputElement>("#file-input");
  const fileNameInput = $<HTMLInputElement>("#file-name");

  async function openLocalFile(file: File): Promise<void> {
    try {
      const doc = await readDesignFile(file.name, await file.text());
      editor.replaceDoc(doc, { file: null, label: isFormFile(file.name) ? m.app_opened_form_step() : m.app_opened_file_step() });
      views.open("canvas");
      camera.fitDesign();
      toast(m.toast_opened_file({ name: file.name }));
    } catch (error) {
      toast(m.toast_could_not_open({ error: errorMessage(error) }), "error");
    }
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (file) await openLocalFile(file);
    fileInput.value = "";
  });
  openLaunchedFiles((file) => void openLocalFile(file));

  function newDesign(): void {
    const doc = createDoc();
    addScreen(doc, "Home");
    editor.replaceDoc(doc, { file: null, label: m.app_new_design_step() });
    views.open("canvas");
    camera.fitDesign();
    toast(showsShortcuts() ? m.toast_new_design({ key: keys("Z") }) : m.app_new_design_undo());
  }

  return {
    save() {
      if (editor.file) {
        void session.save();
        return;
      }
      const name = (fileNameInput.value.trim() || "design").replace(/\.slate$/i, "");
      downloadText(`${name}.slate`, serializeDesign(editor.doc), "text/plain");
    },
    pick: () => fileInput.click(),
    open: openLocalFile,
    create: newDesign,
  };
}
