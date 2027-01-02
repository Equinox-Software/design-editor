// Which file is open: in the top bar and in the title of the window.

import type { Editor } from "../../core/editing/state.ts";
import { m } from "../base/i18n.ts";
import { $ } from "../base/page.ts";

/** The result shows the open file, and whether it has unsaved changes. */
export function createFileBadge(editor: Editor, clicked: () => void): (isDirty: boolean) => void {
  const badge = $<HTMLButtonElement>("#project-badge");
  badge.addEventListener("click", clicked);

  return (isDirty) => {
    const { file } = editor;
    badge.classList.toggle("hidden", !file);
    badge.classList.toggle("unsaved", isDirty);
    badge.textContent = file ? `${file.project} / ${file.path.replace(/\.slate$/i, "")}` : "";
    badge.title = !file ? "" : isDirty ? m.app_file_unsaved_title({ path: file.path }) : m.app_file_saved_title({ path: file.path });
    document.title = `${isDirty ? "• " : ""}${editor.doc.name || m.app_untitled()} · Slate`;
  };
}
