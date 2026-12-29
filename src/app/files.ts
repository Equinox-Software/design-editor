// Files of this computer: opening them, and saving designs that belong to no project.

import { addScreen } from "../core/flow.ts";
import { serializeDesign } from "../core/format/serialize.ts";
import { parseWithLibraries } from "../core/library.ts";
import { createDoc } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { importJsonForms } from "../core/jsonforms/nodes.ts";
import { readJsonFormsBundle } from "../core/jsonforms/bundle.ts";
import type { FileSession } from "../features/projects/file-session.ts";
import { openLaunchedFiles } from "../platform/app-shell.ts";
import { keys, showsShortcuts } from "../ui/shortcut-label.ts";
import { errorMessage } from "../shared/text.ts";
import type { Camera } from "./camera.ts";
import { downloadText } from "./downloads.ts";
import { $ } from "./page.ts";
import { toast } from "./toast.ts";
import type { Views } from "./views.ts";

export interface Files {
  /** Saves to the project the design was opened from; any other design becomes a .slate file. */
  save(): void;
  /** Asks for a file to open. */
  pick(): void;
  create(): void;
}

export function createFiles(editor: Editor, session: FileSession, camera: Camera, views: Views): Files {
  const fileInput = $<HTMLInputElement>("#file-input");
  const fileNameInput = $<HTMLInputElement>("#file-name");

  async function openLocalFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      if (/\.json$/i.test(file.name)) {
        const bundle = readJsonFormsBundle(JSON.parse(text) as unknown);
        if (!bundle) throw new Error("no ui schema in that JSON - expected one, or a { uiSchema, dataSchema } bundle");
        editor.replaceDoc(
          importJsonForms(
            bundle.uiSchema,
            bundle.dataSchema,
            file.name.replace(/(\.(ui|jsonforms|module))?\.json$/i, "") || "JSONForms",
            bundle.messages,
            bundle.formatVersion,
          ),
          {
            file: null,
            label: "Opened form",
          },
        );
      } else {
        editor.replaceDoc(await parseWithLibraries(text, null, async () => null), { file: null, label: "Opened file" });
      }
      views.open("canvas");
      camera.fitDesign();
      toast(`Opened ${file.name}`);
    } catch (error) {
      toast(`Could not open: ${errorMessage(error)}`, "error");
    }
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (file) await openLocalFile(file);
    fileInput.value = "";
  });
  openLaunchedFiles((file) => void openLocalFile(file));

  function newDesign(): void {
    const doc = createDoc("Untitled");
    addScreen(doc, "Home");
    editor.replaceDoc(doc, { file: null, label: "New design" });
    views.open("canvas");
    camera.fitDesign();
    toast(showsShortcuts() ? `New design - ${keys("Z")} brings the last one back` : "New design - Undo brings the last one back");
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
    create: newDesign,
  };
}
