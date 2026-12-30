// Who a key belongs to: the canvas, a control, a field, or what covers the editor.

import type { Editor } from "../../core/editing/state.ts";

/** What takes the keyboard away from the canvas while it is open. */
const COVERS = "#preview:not(.hidden), dialog[open], #menu:not(.hidden)";
const FIELDS = "input, textarea, select, [contenteditable='true']";
const OTHER_VIEW = "#stage[data-view]:not([data-view='canvas'])";
/** What does something of its own with Enter and Space. */
const CONTROLS = "button, a[href], summary, [role='button'], [role='treeitem']";

export const isCovered = (): boolean => document.querySelector(COVERS) !== null;
export const isCanvasShown = (): boolean => document.querySelector(OTHER_VIEW) === null;
export const isField = (target: EventTarget | null): boolean => Boolean((target as HTMLElement | null)?.closest?.(FIELDS));

/** A button that was clicked keeps the focus, but its user is on the canvas again. */
export const isKeyedControl = (target: EventTarget | null): boolean => {
  const control = (target as HTMLElement | null)?.closest?.(CONTROLS);
  return control?.matches(":focus-visible") ?? false;
};

/** The canvas itself has the keyboard, not a panel beside it. */
export const isOnCanvas = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null;
  return !element?.closest || element === document.body || element.closest("#viewport") !== null;
};

/** Whether keys, copying and pasting act on layers: not while typing or while something covers the editor. */
export const ownsKeyboard = (editor: Editor, target: EventTarget | null): boolean => !editor.readOnly && !isCovered() && isCanvasShown() && !isField(target);
