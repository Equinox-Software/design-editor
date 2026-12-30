// Chooses the part of a picture that is shown, by a corner.

import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { rootsOf } from "../editing/changed-roots.ts";
import type { Drag } from "./drag.ts";

export type Corner = "nw" | "ne" | "se" | "sw";

const LEAST_PART = 0.02;
const clamp = (value: number): number => Math.max(0, Math.min(1, value));
const round = (value: number): number => Math.round(value * 10000) / 10000;

/** Moves one edge towards `to` while the opposite one stays, both as parts of the picture. */
function cropAxis(start: number, size: number, isLowEdge: boolean, to: number): { start: number; size: number } {
  const fixed = isLowEdge ? start + size : start;
  const low = isLowEdge ? Math.max(0, Math.min(to, fixed - LEAST_PART)) : fixed;
  const high = isLowEdge ? fixed : Math.min(1, Math.max(to, fixed + LEAST_PART));
  return { start: round(low), size: round(high - low) };
}

export function startCrop(editor: Editor, id: string, corner: Corner): Drag | null {
  const entry = editor.layout().get(id);
  if (!entry || entry.node.type !== "image") return null;
  const crop = { ...(entry.node.imageCrop ?? { x: 0, y: 0, w: 1, h: 1 }) };
  const box = { x: entry.x, y: entry.y, w: entry.w, h: entry.h };
  const roots = rootsOf(editor, [id]);
  editor.beginHistory();

  return {
    move({ world }) {
      const node = findNode(editor.doc.root, id);
      if (!node || node.type !== "image") return;
      const x = cropAxis(crop.x, crop.w, corner.includes("w"), clamp((world.x - box.x) / Math.max(1, box.w)));
      const y = cropAxis(crop.y, crop.h, corner.includes("n"), clamp((world.y - box.y) / Math.max(1, box.h)));
      node.imageCrop = { x: x.start, y: y.start, w: x.size, h: y.size };
      editor.touchDoc(roots);
    },
    end() {
      const node = findNode(editor.doc.root, id);
      if (node?.imageCrop) {
        const { x, y, w, h } = node.imageCrop;
        if (x === 0 && y === 0 && w === 1 && h === 1) delete node.imageCrop;
      }
      editor.commitHistory();
      editor.touchDoc();
    },
    cancel: () => editor.cancelHistory(),
  };
}
