// Changes to all selected layers at once.

import { computeLayout, type LayoutEntry } from "../../core/geometry/layout.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { findNode } from "../../core/design/tree.ts";
import { boundsOf } from "../../core/geometry/box.ts";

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

/** Aligning a multi-selection: match edges of every node's world rect. */
export function align(editor: Editor, mode: "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom"): void {
  const layout = computeLayout(editor.doc);
  const entries = editor
    .selectedIds()
    .map((id) => layout.get(id))
    .filter((entry): entry is LayoutEntry => entry !== undefined);
  const bounds = boundsOf(entries);
  if (!bounds) return;
  editor.update((doc) => {
    for (const id of editor.selectedIds()) {
      const node = findNode(doc.root, id);
      const entry = layout.get(id);
      if (!node || !entry) continue;
      if (mode === "left") node.x += bounds.x - entry.x;
      if (mode === "hcenter") node.x += bounds.x + bounds.w / 2 - (entry.x + entry.w / 2);
      if (mode === "right") node.x += bounds.x + bounds.w - (entry.x + entry.w);
      if (mode === "top") node.y += bounds.y - entry.y;
      if (mode === "vcenter") node.y += bounds.y + bounds.h / 2 - (entry.y + entry.h / 2);
      if (mode === "bottom") node.y += bounds.y + bounds.h - (entry.y + entry.h);
    }
  });
}
