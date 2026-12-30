// Editing texts and screen titles in place.

import { findNode } from "../core/design/tree.ts";
import { instanceAround } from "../core/components/instances.ts";
import type { Editor } from "../core/editing/state.ts";
import { relabelElement } from "../core/jsonforms/control-preview.ts";

export function enterTextEdit(editor: Editor, id: string): void {
  editor.editingId = id;
  // Render first: a fresh text node only exists in the DOM after this.
  editor.emit();
  const element = document.querySelector<HTMLElement>(`#world [data-id="${id}"]`);
  if (!element) {
    editor.editingId = null;
    return;
  }
  // Badges stand in the element of the text, and would be edited and read along with it.
  const extras = [...element.querySelectorAll(":scope > :is(.node-children, .link-badge, .track-badge)")];
  extras.forEach((extra) => extra.remove());
  element.contentEditable = "true";
  element.classList.add("editing");
  element.focus();
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  element.addEventListener("blur", () => commitTextEdit(editor, id, extras), { once: true });
  element.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      // Cancel: put the layer's text back, then blur commits it unchanged.
      element.textContent = findNode(editor.doc.root, id)?.text ?? "";
      element.blur();
    } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      // Enter commits, Shift+Enter inserts a line break, IME Enter is left alone.
      event.preventDefault();
      element.blur();
    }
  });
}

/** Starts renaming a frame in place by double clicking its title on the canvas. */
export function enterTitleEdit(editor: Editor, id: string): void {
  const node = findNode(editor.doc.root, id);
  if (!node || node.type !== "frame") return;
  editor.titleEditingId = id;
  editor.select([id]);
  const element = document.querySelector<HTMLElement>(`#world [data-id="${id}"] > .frame-title`);
  if (!element) {
    editor.titleEditingId = null;
    return;
  }
  const before = node.name;
  element.contentEditable = "true";
  element.classList.add("editing");
  element.focus();
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  const onKeyDown = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      element.textContent = before;
      element.blur();
    } else if (event.key === "Enter") {
      event.preventDefault();
      element.blur();
    }
  };
  element.addEventListener("keydown", onKeyDown);
  element.addEventListener(
    "blur",
    () => {
      element.removeEventListener("keydown", onKeyDown);
      commitTitleEdit(editor, id);
    },
    { once: true },
  );
}

/** Ends an inline frame title edit and stores the new name. */
function commitTitleEdit(editor: Editor, id: string): void {
  const element = document.querySelector<HTMLElement>(`#world [data-id="${id}"] > .frame-title`);
  if (editor.titleEditingId === id) editor.titleEditingId = null;
  const node = findNode(editor.doc.root, id);
  if (!element || !node) {
    editor.emit();
    return;
  }
  element.contentEditable = "false";
  element.classList.remove("editing");
  const name = (element.innerText ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
  if (name && name !== node.name) {
    editor.update((doc) => {
      const target = findNode(doc.root, id);
      if (target) target.name = name;
    });
  } else {
    editor.emit();
  }
}

export function commitTextEdit(editor: Editor, id: string, extras: readonly Element[] = []): void {
  const element = document.querySelector<HTMLElement>(`#world [data-id="${id}"]`);
  const node = findNode(editor.doc.root, id);
  if (editor.editingId === id) editor.editingId = null;
  if (!element || !node) {
    editor.emit();
    return;
  }
  element.contentEditable = "false";
  element.classList.remove("editing");
  const text = (element.innerText ?? element.textContent ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  const measuredHeight = element.scrollHeight;
  element.append(...extras);
  editor.update((doc) => {
    const target = findNode(doc.root, id);
    if (!target) return;
    const isCopied = instanceAround(doc, id) !== null;
    const isLabel = !isCopied && text !== target.text && relabelElement(doc, target, text);
    target.text = text;
    delete target.runs;
    // In a copy the main version decides names and sizes.
    if (isCopied) return;
    if (text.trim() && (!isLabel || target.jsonforms)) target.name = text.trim().slice(0, 40);
    target.h = Math.max(target.h, measuredHeight || target.h);
  });
}
