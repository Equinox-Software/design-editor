// The keyboard on the canvas: one line of the tables below per shortcut.

import type { Editor, Tool } from "../core/editing/state.ts";
import type { Toast } from "../ui/alert.ts";
import {
  createArrowKeys,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  reorder,
  resetZoom,
  toggleSelectionLocked,
  toggleSelectionVisible,
  ungroupSelection,
} from "./actions.ts";
import type { PointerInput } from "./pointer-input.ts";
import { enterTextEdit } from "./text-editing.ts";
import { m } from "../paraglide/messages.js";
import { findNode, findParent, siblingsOf } from "../core/design/tree.ts";
import { linkOf } from "../core/flow/links.ts";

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
  /** Opens a tab of the top bar, counted from 0. */
  showTab?(index: number): void;
  /** Closes what was opened over the canvas with a button, such as the settings. */
  leaveView?(): void;
  /** Moves the focus to the newest message; false when there is none. */
  focusToast?(): boolean;
}

/** What takes the keyboard away from the canvas while it is open. */
const COVERS = "#preview:not(.hidden), dialog[open], #menu:not(.hidden)";
const FIELDS = "input, textarea, select, [contenteditable='true']";

const OTHER_VIEW = "#stage[data-view]:not([data-view='canvas'])";
/** What does something of its own with Enter and Space. */
const CONTROLS = "button, a[href], summary, [role='button'], [role='treeitem']";

const isCovered = (): boolean => document.querySelector(COVERS) !== null;
const isField = (target: EventTarget | null): boolean => Boolean((target as HTMLElement | null)?.closest?.(FIELDS));

const isCanvasShown = (): boolean => document.querySelector(OTHER_VIEW) === null;
/** A button that was clicked keeps the focus, but its user is on the canvas again. */
const isKeyedControl = (target: EventTarget | null): boolean => {
  const control = (target as HTMLElement | null)?.closest?.(CONTROLS);
  return control?.matches(":focus-visible") ?? false;
};
/** The canvas itself has the keyboard, not a panel beside it. */
const isOnCanvas = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null;
  return !element?.closest || element === document.body || element.closest("#viewport") !== null;
};

/** Whether keys, copying and pasting act on layers: not while typing or while something covers the editor. */
export const ownsKeyboard = (editor: Editor, target: EventTarget | null): boolean => !editor.readOnly && !isCovered() && isCanvasShown() && !isField(target);

const TOOL_KEYS: Record<string, Tool> = { v: "select", h: "hand", f: "frame", r: "rect", o: "ellipse", t: "text", i: "icon", m: "image", c: "comment" };
const ARROWS: Record<string, readonly [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

type Shortcuts = Record<string, (event: KeyboardEvent) => void>;

export function attachKeyboard(
  editor: Editor,
  pointer: Pick<PointerInput, "isDragging" | "cancelDrag" | "holdSpace" | "useInMiddle">,
  hooks: KeyboardHooks,
): void {
  const arrows = createArrowKeys(editor);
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

  const inEveryView: Shortcuts = {
    z: ({ shiftKey }) => (shiftKey ? editor.redo() : editor.undo()),
    y: () => editor.redo(),
    j: hooks.focusAgent,
    o: hooks.open,
  };

  const withModifier: Shortcuts = {
    ...inEveryView,
    d: () => duplicateSelection(editor),
    g: ({ shiftKey }) => {
      if (shiftKey) ungroupSelection(editor);
      else if (!groupSelection(editor)) hooks.toast(m.menu_group_warning(), "warning");
    },
    a: () => editor.select(editor.doc.root.map((node) => node.id)),
    "0": hooks.fit,
    "+": hooks.zoomIn,
    "=": hooks.zoomIn,
    "-": hooks.zoomOut,
    "]": () => reorder(editor, 1),
    "[": () => reorder(editor, -1),
  };

  const withShiftAndModifier: Shortcuts = {
    h: () => toggleSelectionVisible(editor),
    l: () => toggleSelectionLocked(editor),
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

  /** Uses the chosen tool, edits a selected text, follows a link, or goes to the first layer inside. */
  const enter = (): void => {
    if (editor.tool !== "select") {
      if (editor.tool !== "link" && editor.tool !== "tag") pointer.useInMiddle(editor.tool);
      return;
    }
    const ids = editor.selectedIds();
    const node = ids.length === 1 ? findNode(editor.doc.root, ids[0]) : null;
    if (node?.type === "text") {
      enterTextEdit(editor, node.id);
      return;
    }
    const link = node && linkOf(node);
    if (link) {
      hooks.navigate(link.screen, link.state);
      return;
    }
    const [first] = ids.length === 0 ? editor.doc.root : (node?.children ?? []);
    if (first) editor.select([first.id]);
  };

  const selectParent = (): void => {
    const parent = findParent(editor.doc.root, editor.selectedIds()[0] ?? "");
    if (parent) editor.select([parent.id]);
  };

  /** Goes round the layers beside the selected one. */
  const selectBeside = (step: 1 | -1): void => {
    const id = editor.selectedIds()[0];
    const siblings = siblingsOf(editor.doc, id);
    const index = siblings.findIndex((node) => node.id === id);
    editor.select([siblings[(index + step + siblings.length) % siblings.length].id]);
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
    if (!event.repeat) arrows.release();
    if (event.defaultPrevented || isCovered()) return;
    const hasModifier = event.metaKey || event.ctrlKey;
    if (event.altKey && !hasModifier && /^Digit[1-9]$/.test(event.code)) {
      event.preventDefault();
      hooks.showTab?.(Number(event.code.slice(-1)) - 1);
      return;
    }
    if (event.altKey && !hasModifier && event.code === "KeyT" && hooks.focusToast?.()) {
      event.preventDefault();
      return;
    }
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
    if (!isCanvasShown()) {
      if (event.key === "Escape") hooks.leaveView?.();
      else if (hasModifier) run(inEveryView, event);
      else if (!event.altKey) run({ p: hooks.preview, "?": hooks.shortcuts }, event);
      return;
    }
    if (isKeyedControl(event.target) && (event.code === "Space" || event.key === "Enter")) return;
    if (event.code === "Space") {
      event.preventDefault();
      pointer.holdSpace(true);
      return;
    }
    if (hasModifier && event.shiftKey && run(withShiftAndModifier, event)) return;
    if (hasModifier && run(withModifier, event)) return;
    if (event.key === "Escape") leave();
    else if (event.key === "Enter") {
      if (event.shiftKey) selectParent();
      else enter();
    } else if (event.key === "Tab" && editor.selection.size > 0 && isOnCanvas(event.target)) {
      event.preventDefault();
      selectBeside(event.shiftKey ? -1 : 1);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      deleteSelection(editor);
    } else if (event.key in ARROWS) {
      event.preventDefault();
      const [x, y] = ARROWS[event.key];
      const step = event.shiftKey ? editor.nudge.big : editor.nudge.small;
      arrows.press(x * step, y * step, hasModifier, event.repeat);
    } else if (!hasModifier && !event.altKey) run(single, event);
  });

  window.addEventListener("blur", arrows.release);
  window.addEventListener("keyup", (event) => {
    if (event.key in ARROWS) arrows.release();
    if (event.code === "Space") pointer.holdSpace(false);
  });
}
