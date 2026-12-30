// Moving and resizing layers with the arrow keys.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { rootsOf } from "../editing/changed-roots.ts";

type Change = (node: DesignNode) => void;

const movedBy =
  (dx: number, dy: number): Change =>
  (node) => {
    node.x += dx;
    node.y += dy;
  };

const LEAST_SIZE = 4;
/** Larger or smaller, from the top left corner. */
const resizedBy =
  (dw: number, dh: number): Change =>
  (node) => {
    node.w = Math.max(LEAST_SIZE, node.w + dw);
    node.h = Math.max(LEAST_SIZE, node.h + dh);
  };

function changeSelected(editor: Editor, doc: DesignDoc, change: Change): void {
  for (const id of editor.selectedIds()) {
    const node = findNode(doc.root, id);
    if (node && !node.locked) change(node);
  }
}

export interface ArrowKeys {
  /** Moves or resizes the selection. A repeated press belongs to a key that is held down. */
  press(x: number, y: number, resizes: boolean, isRepeated: boolean): void;
  /** Ends what a held key did, as one step of the history. */
  release(): void;
}

/** While a key is held down only the canvas follows, as in a drag. */
export function createArrowKeys(editor: Editor): ArrowKeys {
  let isHeld = false;
  return {
    press(x, y, resizes, isRepeated) {
      const ids = editor.selectedIds();
      if (ids.length === 0) return;
      const change = resizes ? resizedBy(x, y) : movedBy(x, y);
      if (!isRepeated) {
        editor.update((doc) => changeSelected(editor, doc, change), undefined, rootsOf(editor, ids));
        return;
      }
      if (!isHeld) editor.beginHistory();
      isHeld = true;
      changeSelected(editor, editor.doc, change);
      editor.touchDoc(rootsOf(editor, ids));
    },
    release() {
      if (!isHeld) return;
      isHeld = false;
      editor.commitHistory();
      editor.touchDoc();
    },
  };
}
