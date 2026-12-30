// Changes to all selected layers at once.

import { type Bounds, boundsOf } from "../../core/geometry/box.ts";
import { computeLayout } from "../../core/geometry/layout.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";

/** Changes every selected layer: as one step, or as part of the drag that is going on. */
export function updateSelected(editor: Editor, mutate: (node: DesignNode) => void): void {
  const change = (doc: DesignDoc): void => {
    for (const id of editor.selectedIds()) {
      const node = findNode(doc.root, id);
      if (node) mutate(node);
    }
  };
  if (!editor.isPending()) {
    editor.update(change);
    return;
  }
  change(editor.doc);
  editor.touchDoc();
}

/** What a field does with its value to every selected layer. */
export const setsSelected =
  <T>(editor: Editor, change: (node: DesignNode, value: T) => void) =>
  (value: T): void =>
    updateSelected(editor, (node) => change(node, value));

export type AlignMode = "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom";

/** How far a layer has to move to line up with all of them together. */
const SHIFTS: Record<AlignMode, (all: Bounds, layer: Bounds) => { x?: number; y?: number }> = {
  left: (all, layer) => ({ x: all.x - layer.x }),
  hcenter: (all, layer) => ({ x: all.x + all.w / 2 - (layer.x + layer.w / 2) }),
  right: (all, layer) => ({ x: all.x + all.w - (layer.x + layer.w) }),
  top: (all, layer) => ({ y: all.y - layer.y }),
  vcenter: (all, layer) => ({ y: all.y + all.h / 2 - (layer.y + layer.h / 2) }),
  bottom: (all, layer) => ({ y: all.y + all.h - (layer.y + layer.h) }),
};

/** Matches an edge or the middle of all selected layers, wherever they are in the tree. */
export function align(editor: Editor, mode: AlignMode): void {
  const layout = computeLayout(editor.doc);
  const ids = editor.selectedIds();
  const all = boundsOf(ids.flatMap((id) => layout.get(id) ?? []));
  if (!all) return;
  editor.update((doc) => {
    for (const id of ids) {
      const node = findNode(doc.root, id);
      const entry = layout.get(id);
      if (!node || !entry) continue;
      const { x = 0, y = 0 } = SHIFTS[mode](all, entry);
      node.x += x;
      node.y += y;
    }
  });
}
