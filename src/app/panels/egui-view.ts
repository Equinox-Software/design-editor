// The design as egui code, and designs from such code.

import type { Editor } from "../../core/editing/state.ts";
import { createCodeField } from "../../features/code/code-field.ts";
import { say } from "../../ui/alert.ts";
import { errorMessage } from "../../shared/text.ts";
import { copyText, downloadText } from "../files/downloads.ts";
import { $ } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import type { View } from "../shell/views.ts";
import { m } from "../base/i18n.ts";
import { exportEgui } from "../../exchange/code/egui-export.ts";
import { importEgui } from "../../exchange/code/egui-import.ts";

export function createEguiView(editor: Editor, showCanvas: () => void): View {
  const rustCode = createCodeField($<HTMLTextAreaElement>("#rust-code"), { language: "rust", comment: "//" });
  const rustError = $("#rust-error");
  const rustStatus = $("#rust-status");

  function generateEgui(): void {
    rustCode.value = exportEgui(editor.doc);
    say(rustError, "");
    const lines = rustCode.value.split("\n").length;
    rustStatus.textContent = m.app_egui_lines({ count: lines });
  }

  $<HTMLButtonElement>("#rust-export").addEventListener("click", generateEgui);
  $<HTMLButtonElement>("#rust-import").addEventListener("click", () => {
    try {
      editor.replaceDoc(importEgui(rustCode.value, editor.doc.name || "egui"), { label: m.app_egui_step() });
      say(rustError, "");
      showCanvas();
      toast(m.app_egui_imported(), "success");
    } catch (error) {
      say(rustError, errorMessage(error), "error");
    }
  });
  $<HTMLButtonElement>("#rust-copy").addEventListener("click", () => copyText(rustCode.value, m.app_egui_copy()));
  $<HTMLButtonElement>("#rust-download").addEventListener("click", () => {
    downloadText(`${(editor.doc.name || "design").replace(/[^\w.-]+/g, "_")}_ui.rs`, rustCode.value, "text/rust");
  });

  return { id: "rust", panel: $("#rust-panel"), show: generateEgui };
}
