// Drags that span a box on the canvas: selecting what it touches, or drawing a
// new shape.

import type { Bounds } from "../../core/geometry/layout.ts";
import { createNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { topMostIds } from "../../core/editing/structure.ts";
import { placeLayer } from "../actions.ts";
import { screenToWorld, worldToScreen } from "../canvas.ts";
import type { Point } from "../pointer.ts";
import type { Drag } from "./drag.ts";

/** Boxes up to this size on the screen are a click with an unsteady hand. */
const LEAST_MARQUEE = 3;
const LEAST_SHAPE = 6;
const DEFAULT_SHAPE = { w: 240, h: 160 };

const boxBetween = (a: Point, b: Point): Bounds => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
const touches = (a: Bounds, b: Bounds): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Selects the layers in the box, besides `kept`. */
export function startMarquee(editor: Editor, start: Point, kept: readonly string[]): Drag {
  return {
    move({ screen }) {
      editor.marquee = boxBetween(start, screen);
      editor.emit();
    },
    end() {
      const box = editor.marquee;
      editor.marquee = null;
      if (!box || (box.w <= LEAST_MARQUEE && box.h <= LEAST_MARQUEE)) {
        editor.emit();
        return;
      }
      const { zoom } = editor.view;
      const area = { ...screenToWorld(editor.view, box.x, box.y), w: box.w / zoom, h: box.h / zoom };
      const hits = [...editor.layout().values()].filter((entry) => touches(entry, area)).map((entry) => entry.node.id);
      editor.select([...new Set([...kept, ...topMostIds(editor.doc, hits)])]);
    },
    cancel() {},
  };
}

export type Shape = "frame" | "rect" | "ellipse";

/** Draws a shape as large as the box; a click makes one of a usual size. */
export function startShape(editor: Editor, start: Point, shape: Shape): Drag {
  let box: Bounds | null = null;
  return {
    move({ world }) {
      box = boxBetween(start, world);
      const { zoom } = editor.view;
      editor.marquee = { ...worldToScreen(editor.view, box.x, box.y), w: box.w * zoom, h: box.h * zoom };
      editor.emit();
    },
    end() {
      editor.marquee = null;
      const { x, y, w, h } = box && box.w > LEAST_SHAPE && box.h > LEAST_SHAPE ? box : { ...start, ...DEFAULT_SHAPE };
      placeLayer(editor, createNode(shape, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }), start);
    },
    cancel() {},
  };
}
