// The keys with a name: they walk through the layers, leave, delete and move.

import { findNode, findParent, siblingsOf } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { linkOf } from "../../core/flow/links.ts";
import { deleteSelection } from "../editing/actions.ts";
import { enterTextEdit } from "../editing/text-editing.ts";
import type { ArrowKeys } from "./arrow-keys.ts";
import { isOnCanvas } from "./keyboard-owner.ts";
import type { PointerInput } from "./pointer-input.ts";
import { setTool } from "./shortcuts.ts";

export interface NamedKeyHooks {
  /** Show a screen (and state) on the canvas - used by links. */
  navigate(screen: string, state?: string): void;
}

type NamedKeys = Record<string, (event: KeyboardEvent) => void>;

const ARROWS: Record<string, readonly [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export const isArrow = (key: string): boolean => Object.hasOwn(ARROWS, key);

export function createNamedKeys(
  editor: Editor,
  pointer: Pick<PointerInput, "isDragging" | "cancelDrag" | "useInMiddle">,
  arrows: ArrowKeys,
  hooks: NamedKeyHooks,
): NamedKeys {
  const leave = (): void => {
    if (pointer.isDragging()) {
      pointer.cancelDrag();
      editor.emit();
    } else if (editor.tool !== "select") setTool(editor, "select");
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
  const selectBeside = (event: KeyboardEvent): void => {
    if (editor.selection.size === 0 || !isOnCanvas(event.target)) return;
    event.preventDefault();
    const id = editor.selectedIds()[0];
    const siblings = siblingsOf(editor.doc, id);
    const index = siblings.findIndex((node) => node.id === id);
    const step = event.shiftKey ? -1 : 1;
    editor.select([siblings[(index + step + siblings.length) % siblings.length].id]);
  };

  const remove = (event: KeyboardEvent): void => {
    event.preventDefault();
    deleteSelection(editor);
  };

  const pressArrow = (event: KeyboardEvent): void => {
    event.preventDefault();
    const [x, y] = ARROWS[event.key];
    const step = event.shiftKey ? editor.nudge.big : editor.nudge.small;
    arrows.press(x * step, y * step, event.metaKey || event.ctrlKey, event.repeat);
  };

  return {
    Escape: leave,
    Enter: ({ shiftKey }) => (shiftKey ? selectParent() : enter()),
    Tab: selectBeside,
    Delete: remove,
    Backspace: remove,
    ...Object.fromEntries(Object.keys(ARROWS).map((key) => [key, pressArrow])),
  };
}
