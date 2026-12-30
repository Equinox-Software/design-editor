// Editing texts and screen titles in place.

import { instanceAround } from "../../core/components/instances.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { relabelElement } from "../../core/jsonforms/control-preview.ts";

const textElement = (id: string): HTMLElement | null => document.querySelector<HTMLElement>(`#world [data-id="${id}"]`);
const titleElement = (id: string): HTMLElement | null => document.querySelector<HTMLElement>(`#world [data-id="${id}"] > .frame-title`);

interface InPlaceEdit {
  /** What Escape puts back. */
  original(): string;
  /** Shift+Enter breaks the line, and the Enter of an input method is left alone. */
  hasLines: boolean;
  /** The focus left the element. */
  ended(): void;
}

/** Makes an element editable with its text selected. Enter and Escape end that by taking the focus away. */
function editInPlace(element: HTMLElement, { original, hasLines, ended }: InPlaceEdit): void {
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
    const isEnter = event.key === "Enter" && !(hasLines && (event.shiftKey || event.isComposing));
    if (event.key !== "Escape" && !isEnter) return;
    event.preventDefault();
    if (event.key === "Escape") element.textContent = original();
    element.blur();
  };
  element.addEventListener("keydown", onKeyDown);
  element.addEventListener(
    "blur",
    () => {
      element.removeEventListener("keydown", onKeyDown);
      ended();
    },
    { once: true },
  );
}

/** Returns what was written. */
function endInPlace(element: HTMLElement): string {
  element.contentEditable = "false";
  element.classList.remove("editing");
  return element.innerText ?? element.textContent ?? "";
}

export function enterTextEdit(editor: Editor, id: string): void {
  editor.editingId = id;
  // Render first: a fresh text node only exists in the DOM after this.
  editor.emit();
  const element = textElement(id);
  if (!element) {
    editor.editingId = null;
    return;
  }
  // Badges stand in the element of the text, and would be edited and read along with it.
  const extras = [...element.querySelectorAll(":scope > :is(.node-children, .link-badge, .track-badge)")];
  extras.forEach((extra) => extra.remove());
  editInPlace(element, {
    original: () => findNode(editor.doc.root, id)?.text ?? "",
    hasLines: true,
    ended: () => commitTextEdit(editor, id, extras),
  });
}

export function commitTextEdit(editor: Editor, id: string, extras: readonly Element[] = []): void {
  const element = textElement(id);
  const node = findNode(editor.doc.root, id);
  if (editor.editingId === id) editor.editingId = null;
  if (!element || !node) {
    editor.emit();
    return;
  }
  const text = endInPlace(element).replace(/\r\n?/g, "\n").replace(/\n+$/, "");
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

/** Starts renaming a frame in place by double clicking its title on the canvas. */
export function enterTitleEdit(editor: Editor, id: string): void {
  const node = findNode(editor.doc.root, id);
  if (!node || node.type !== "frame") return;
  editor.titleEditingId = id;
  editor.select([id]);
  const element = titleElement(id);
  if (!element) {
    editor.titleEditingId = null;
    return;
  }
  const { name } = node;
  editInPlace(element, { original: () => name, hasLines: false, ended: () => commitTitleEdit(editor, id) });
}

/** Ends an inline frame title edit and stores the new name. */
function commitTitleEdit(editor: Editor, id: string): void {
  const element = titleElement(id);
  if (editor.titleEditingId === id) editor.titleEditingId = null;
  const node = findNode(editor.doc.root, id);
  if (!element || !node) {
    editor.emit();
    return;
  }
  const name = endInPlace(element).replace(/\s+/g, " ").trim();
  if (!name || name === node.name) {
    editor.emit();
    return;
  }
  editor.update((doc) => {
    const target = findNode(doc.root, id);
    if (target) target.name = name;
  });
}
