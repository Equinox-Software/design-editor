// Renaming a layer in its row.

import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { el } from "../../ui/dom.ts";

/** Puts a field in place of the name; Enter keeps what was typed, Escape does not. */
export function renameLayer(editor: Editor, id: string, name: HTMLElement): void {
  const before = findNode(editor.doc.root, id)?.name ?? "";
  const input = el("input", "layer-rename w-full py-px px-0.75 rounded-sm bg-base-100 [font:inherit]");
  input.value = before;
  name.replaceChildren(input);
  input.focus();
  input.select();
  input.addEventListener("blur", () => {
    input.remove();
    const value = input.value.trim() || before;
    name.textContent = value;
    if (value === before) return;
    editor.update((doc) => {
      const target = findNode(doc.root, id);
      if (target) target.name = value;
    });
  });
  const list = name.closest<HTMLElement>("[role='tree']");
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") input.value = before;
    if (event.key === "Enter" || event.key === "Escape") {
      input.blur();
      list?.focus({ preventScroll: true });
    }
    event.stopPropagation();
  });
}
