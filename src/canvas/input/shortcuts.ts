// The shortcuts of the editor, one line each, in a table for every way to press them.

import type { Editor, Tool } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import type { Toast } from "../../ui/alert.ts";
import { duplicateSelection, groupSelection, reorder, toggleSelectionLocked, toggleSelectionVisible, ungroupSelection } from "../editing/actions.ts";
import { resetZoom } from "../zoom.ts";

export interface ShortcutHooks {
  focusAgent(): void;
  /** Tags the selection for the agent. */
  tag(): void;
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
  toast: Toast;
}

/** What a key does, by its name in small letters. */
export type Shortcuts = Record<string, (event: KeyboardEvent) => void>;

const TOOL_KEYS: Record<string, Tool> = { v: "select", h: "hand", f: "frame", r: "rect", o: "ellipse", t: "text", i: "icon", m: "image", c: "comment" };

export function setTool(editor: Editor, tool: Tool): void {
  editor.tool = tool;
  editor.emit();
}

export interface ShortcutTables {
  /** Ctrl or Cmd, also while typing. */
  withModifierAnywhere: Shortcuts;
  /** Ctrl or Cmd, outside of fields. */
  withModifierInEveryView: Shortcuts;
  withModifier: Shortcuts;
  withShiftAndModifier: Shortcuts;
  single: Shortcuts;
  /** Without the canvas, or without the right to change the design. */
  singleInOtherViews: Shortcuts;
  singleWhenReadOnly: Shortcuts;
}

export function createShortcuts(editor: Editor, hooks: ShortcutHooks): ShortcutTables {
  const zooming: Shortcuts = { "0": hooks.fit, "+": hooks.zoomIn, "=": hooks.zoomIn, "-": hooks.zoomOut };
  const singleWhenReadOnly: Shortcuts = { ...zooming, p: hooks.preview, "1": () => resetZoom(editor), "2": hooks.fitSelection };
  const withModifierInEveryView: Shortcuts = {
    z: ({ shiftKey }) => (shiftKey ? editor.redo() : editor.undo()),
    y: () => editor.redo(),
    j: hooks.focusAgent,
    o: hooks.open,
  };

  return {
    withModifierAnywhere: {
      k: ({ shiftKey }) => (shiftKey ? hooks.component() : hooks.palette()),
      f: hooks.find,
    },
    withModifierInEveryView,
    withModifier: {
      ...withModifierInEveryView,
      ...zooming,
      d: () => duplicateSelection(editor),
      g: ({ shiftKey }) => {
        if (shiftKey) ungroupSelection(editor);
        else if (!groupSelection(editor)) hooks.toast(m.menu_group_warning(), "warning");
      },
      a: () => editor.select(editor.doc.root.map((node) => node.id)),
      "]": () => reorder(editor, 1),
      "[": () => reorder(editor, -1),
    },
    withShiftAndModifier: {
      h: () => toggleSelectionVisible(editor),
      l: () => toggleSelectionLocked(editor),
    },
    single: {
      ...singleWhenReadOnly,
      ...Object.fromEntries(Object.entries(TOOL_KEYS).map(([key, tool]) => [key, () => setTool(editor, tool)])),
      l: () => {
        if (editor.selectedIds().length > 0) setTool(editor, "link");
      },
      a: hooks.tag,
      "1": ({ shiftKey }) => (shiftKey ? hooks.fit() : resetZoom(editor)),
      "?": hooks.shortcuts,
      "\\": hooks.togglePanels,
    },
    singleInOtherViews: { p: hooks.preview, "?": hooks.shortcuts },
    singleWhenReadOnly,
  };
}
