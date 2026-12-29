// The design as egui code, and designs from such code.

import type { Editor } from "../core/state.ts";
import { exportEgui, importEgui } from "../exchange/egui.ts";
import { createCodeField } from "../features/code/code-field.ts";
import { say } from "../ui/alert.ts";
import { errorMessage } from "../shared/text.ts";
import { copyText, downloadText } from "./downloads.ts";
import { $ } from "./page.ts";
import { toast } from "./toast.ts";
import type { View } from "./views.ts";

export function createEguiView(editor: Editor, showCanvas: () => void): View {
  const rustCode = createCodeField($<HTMLTextAreaElement>("#rust-code"), { language: "rust", comment: "//" });
  const rustError = $("#rust-error");
  const rustStatus = $("#rust-status");

  function generateEgui(): void {
    rustCode.value = exportEgui(editor.doc);
    say(rustError, "");
    const lines = rustCode.value.split("\n").length;
    rustStatus.textContent = `${lines} lines · egui target`;
  }

  $<HTMLButtonElement>("#rust-export").addEventListener("click", generateEgui);
  $<HTMLButtonElement>("#rust-import").addEventListener("click", () => {
    try {
      editor.replaceDoc(importEgui(rustCode.value, editor.doc.name || "egui"), { label: "Imported egui" });
      say(rustError, "");
      showCanvas();
      toast("Imported the egui layout", "success");
    } catch (error) {
      say(rustError, errorMessage(error), "error");
    }
  });
  $<HTMLButtonElement>("#rust-copy").addEventListener("click", () => copyText(rustCode.value, "egui code"));
  $<HTMLButtonElement>("#rust-download").addEventListener("click", () => {
    downloadText(`${(editor.doc.name || "design").replace(/[^\w.-]+/g, "_")}_ui.rs`, rustCode.value, "text/rust");
  });

  return { id: "rust", panel: $("#rust-panel"), show: generateEgui };
}
