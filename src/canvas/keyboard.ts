// The keyboard on the canvas: one line of the tables below per shortcut.

import { linkOf } from "../core/flow.ts";
import { findNode } from "../core/model.ts";
import type { Editor, Tool } from "../core/state.ts";
import type { Toast } from "../ui/alert.ts";
import { deleteSelection, duplicateSelection, groupSelection, nudge, reorder, resetZoom, ungroupSelection } from "./actions.ts";
import type { PointerInput } from "./pointer-input.ts";
import { enterTextEdit } from "./text-editing.ts";

export interface KeyboardHooks {
  focusAgent(): void;
  /** Tags the selection for the agent. */
  tag(): void;
  save(): void;
  open(): void;
  /** Shows the shortcut overview. */
  shortcuts(): void;
  preview(): void;
  fit(): void;
  fitSelection(): void;
  /** Opens the search over commands, layers and screens. */
  palette(): void;
  find(): void;
  component(): void;
  /** Shows or hides the panels around the canvas. */
  togglePanels(): void;
  zoomIn(): void;
  zoomOut(): void;
  /** Show a screen (and state) on the canvas - used by links. */
  navigate(screen: string, state?: string): void;
  toast: Toast;
  /** Copies the look of the selected layer and pastes it onto the selection. */
  copyStyle?(): void;
  pasteStyle?(): void;
}

/** What takes the keyboard away from the canvas while it is open. */
const COVERS = ".wizard-backdrop, #preview:not(.hidden), dialog[open], #menu:not(.hidden)";
const FIELDS = "input, textarea, select, [contenteditable='true']";

const isCovered = (): boolean => document.querySelector(COVERS) !== null;
const isField = (target: EventTarget | null): boolean => Boolean((target as HTMLElement | null)?.closest?.(FIELDS));

/** Whether keys, copying and pasting act on layers: not while typing or while something covers the editor. */
export const ownsKeyboard = (editor: Editor, target: EventTarget | null): boolean => !editor.readOnly && !isCovered() && !isField(target);

const TOOL_KEYS: Record<string, Tool> = { v: "select", h: "hand", f: "frame", r: "rect", o: "ellipse", t: "text", i: "icon", m: "image", c: "comment" };
const ARROWS: Record<string, readonly [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

type Shortcuts = Record<string, (event: KeyboardEvent) => void>;

export function attachKeyboard(editor: Editor, pointer: Pick<PointerInput, "isDragging" | "cancelDrag" | "holdSpace">, hooks: KeyboardHooks): void {
  const setTool = (tool: Tool): void => {
    editor.tool = tool;
    editor.emit();
  };

  const looking: Shortcuts = {
    p: hooks.preview,
    "0": hooks.fit,
    "1": () => resetZoom(editor),
    "2": hooks.fitSelection,
    "+": hooks.zoomIn,
    "=": hooks.zoomIn,
    "-": hooks.zoomOut,
  };

  const withModifierAnywhere: Shortcuts = {
    k: ({ shiftKey }) => (shiftKey ? hooks.component() : hooks.palette()),
    f: hooks.find,
  };

  const withModifier: Shortcuts = {
    z: ({ shiftKey }) => (shiftKey ? editor.redo() : editor.undo()),
    y: () => editor.redo(),
    d: () => duplicateSelection(editor),
    g: ({ shiftKey }) => {
      if (shiftKey) ungroupSelection(editor);
      else if (!groupSelection(editor)) hooks.toast("Only layers of the same frame can be grouped, screens cannot", "warning");
    },
    a: () => editor.select(editor.doc.root.map((node) => node.id)),
    j: hooks.focusAgent,
    o: hooks.open,
    "0": hooks.fit,
    "+": hooks.zoomIn,
    "=": hooks.zoomIn,
    "-": hooks.zoomOut,
    "]": () => reorder(editor, 1),
    "[": () => reorder(editor, -1),
  };

  const single: Shortcuts = {
    ...looking,
    ...Object.fromEntries(Object.entries(TOOL_KEYS).map(([key, tool]) => [key, () => setTool(tool)])),
    l: () => {
      if (editor.selectedIds().length > 0) setTool("link");
    },
    a: hooks.tag,
    "1": ({ shiftKey }) => (shiftKey ? hooks.fit() : resetZoom(editor)),
    "?": hooks.shortcuts,
    "\\": hooks.togglePanels,
  };

  const leave = (): void => {
    if (pointer.isDragging()) {
      pointer.cancelDrag();
      editor.emit();
    } else if (editor.tool !== "select") setTool("select");
    else editor.clearSelection();
  };

  /** Edits a selected text, or follows the link of another layer. */
  const enter = (): void => {
    const ids = editor.selectedIds();
    const node = ids.length === 1 ? findNode(editor.doc.root, ids[0]) : null;
    if (node?.type === "text") {
      enterTextEdit(editor, node.id);
      return;
    }
    const link = node && linkOf(node);
    if (link) hooks.navigate(link.screen, link.state);
  };

  const run = (shortcuts: Shortcuts, event: KeyboardEvent): boolean => {
    const key = event.key.toLowerCase();
    if (!Object.hasOwn(shortcuts, key)) return false;
    // Also keeps a letter out of a field that gets the focus.
    event.preventDefault();
    shortcuts[key](event);
    return true;
  };

  // Save works everywhere, also while typing in a field and on Windows/Linux
  // where Ctrl+S would otherwise open the browser's own save dialog.
  window.addEventListener(
    "keydown",
    (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      hooks.save();
    },
    true,
  );

  window.addEventListener("keydown", (event) => {
    if (isCovered()) return;
    const hasModifier = event.metaKey || event.ctrlKey;
    if (hasModifier && event.altKey && !editor.readOnly && (event.key.toLowerCase() === "c" || event.key.toLowerCase() === "v")) {
      event.preventDefault();
      if (event.key.toLowerCase() === "c") hooks.copyStyle?.();
      else hooks.pasteStyle?.();
      return;
    }
    if (editor.readOnly) {
      if (!hasModifier && !event.altKey) run(looking, event);
      return;
    }
    if (hasModifier && run(withModifierAnywhere, event)) return;
    if (isField(event.target)) return;
    if (event.code === "Space") {
      event.preventDefault();
      pointer.holdSpace(true);
      return;
    }
    if (hasModifier && run(withModifier, event)) return;
    if (event.key === "Escape") leave();
    else if (event.key === "Enter") enter();
    else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      deleteSelection(editor);
    } else if (event.key in ARROWS) {
      event.preventDefault();
      const [x, y] = ARROWS[event.key];
      const step = event.shiftKey ? editor.nudge.big : editor.nudge.small;
      nudge(editor, x * step, y * step);
    } else if (!hasModifier && !event.altKey) run(single, event);
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "Space") pointer.holdSpace(false);
  });
}
