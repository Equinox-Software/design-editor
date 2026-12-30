// Resizes one layer by a handle.

import { spacingMeasurements } from "../../core/geometry/measurements.ts";
import { findNode } from "../../core/design/tree.ts";
import { resizeBox, snapTargets } from "../../core/geometry/snap.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { Point } from "../coordinates.ts";
import { rootsOf } from "../editing/changed-roots.ts";
import type { Drag } from "./drag.ts";

const LEAST_SIZE = 4;

export function startResize(editor: Editor, start: Point, handle: string, id: string): Drag | null {
  const entries = editor.layout();
  const entry = entries.get(id);
  if (!entry) return null;
  editor.beginHistory();
  const parent = entry.parentId ? entries.get(entry.parentId)! : null;
  const origin = { x: parent?.x ?? 0, y: parent?.y ?? 0 };
  const before = { x: entry.x, y: entry.y, w: entry.node.w, h: entry.node.h };
  const roots = rootsOf(editor, [id]);
  const targets = snapTargets(editor.doc, entries, [id]);
  const isPlacedByStack = Boolean(parent?.node.stack);

  return {
    move({ world }, keys) {
      const node = findNode(editor.doc.root, id);
      if (!node) return;
      const { box, guides } = resizeBox(before, handle, {
        dx: world.x - start.x,
        dy: world.y - start.y,
        keepRatio: keys.shiftKey,
        targets,
        threshold: keys.altKey ? 0 : editor.snapDistance / editor.view.zoom,
        kinds: editor.snap,
      });
      const left = Math.round(box.x - origin.x);
      const top = Math.round(box.y - origin.y);
      node.w = Math.max(LEAST_SIZE, Math.round(box.x + box.w - origin.x) - left);
      node.h = Math.max(LEAST_SIZE, Math.round(box.y + box.h - origin.y) - top);
      if (!isPlacedByStack) {
        if (handle.includes("w")) node.x = left;
        if (handle.includes("n")) node.y = top;
      }
      editor.guides = guides;
      const { x, y, w, h } = node;
      editor.measurements = spacingMeasurements({ x: origin.x + x, y: origin.y + y, w, h }, targets);
      editor.dragReadout = { x, y, w, h };
      editor.touchDoc(roots);
    },
    end() {
      editor.commitHistory();
      editor.touchDoc();
    },
    cancel: () => editor.cancelHistory(),
  };
}
