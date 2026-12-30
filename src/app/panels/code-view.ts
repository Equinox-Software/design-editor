// The design as text, to read and to edit.

import { serializeDesign } from "../../core/format/serialize.ts";
import { parseWithLibraries } from "../../core/format/library.ts";
import type { Editor } from "../../core/editing/state.ts";
import { createCodeField } from "../../features/code/code-field.ts";
import { say } from "../../ui/alert.ts";
import { errorMessage } from "../../shared/text.ts";
import { $ } from "../base/page.ts";
import { parseInProject } from "../base/storage.ts";
import { toast } from "../base/toast.ts";
import type { View } from "../shell/views.ts";
import { m } from "../base/i18n.ts";
import { checkSlate } from "../../exchange/code/slate-check.ts";
import { formatSlate } from "../../exchange/code/slate-format.ts";
import { suggestSlate } from "../../exchange/code/suggestions.ts";

export function createCodeView(editor: Editor): View {
  const codeInput = createCodeField($<HTMLTextAreaElement>("#code-input"), {
    language: "slate",
    check: checkSlate,
    format: formatSlate,
    suggest: suggestSlate,
    comment: "#",
    submit: () => applyCode(),
  });
  const codeError = $("#code-error");

  /** The design as the code field last showed it; what differs from it was typed. */
  let shownCode = "";
  let shownCodeName = "";

  /** Shows the design as text, but keeps text that was typed and not applied yet. */
  function showCode(): void {
    const text = serializeDesign(editor.doc);
    const name = editor.file ? `${editor.file.project}/${editor.file.path}` : `${editor.doc.name || m.app_untitled()}.slate`;
    const isSame = name === shownCodeName;
    shownCodeName = $("#code-file-name").textContent = name;
    say(codeError, "");
    if (!isSame || codeInput.value === shownCode || codeInput.value === text) codeInput.value = shownCode = text;
    else if (text !== shownCode) say(codeError, m.app_code_changed(), "warning");
  }

  async function applyCode(): Promise<void> {
    const [problem] = codeInput.check();
    if (problem?.severity === "error") {
      codeInput.reveal({ start: problem.start, end: problem.start });
      return;
    }
    try {
      const { file } = editor;
      const doc = file ? await parseInProject(file.project, file.path, codeInput.value) : await parseWithLibraries(codeInput.value, null, async () => null);
      editor.replaceDoc(doc, { label: m.app_code_step() });
      revertCode();
      toast(m.app_code_applied(), "success");
    } catch (error) {
      say(codeError, errorMessage(error), "error");
    }
  }

  function revertCode(): void {
    codeInput.value = shownCode = serializeDesign(editor.doc);
    say(codeError, "");
  }
  $<HTMLButtonElement>("#code-apply").addEventListener("click", () => void applyCode());
  $<HTMLButtonElement>("#code-revert").addEventListener("click", revertCode);

  return { id: "code", panel: $("#code-panel"), show: showCode };
}
