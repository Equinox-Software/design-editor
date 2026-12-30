// Moving and zooming the view with a wheel or two fingers.

import type { Editor } from "../../core/editing/state.ts";
import { type Point, screenPoint, screenToWorld } from "../coordinates.ts";
import { zoomAt, zoomTo } from "../zoom.ts";

export interface Pinch {
  /** Returns whether this is the second finger, which starts a pinch. */
  press(id: number, at: Point): boolean;
  /** Returns whether the pointer belongs to a pinch. */
  move(id: number, at: () => Point): boolean;
  release(id: number): void;
}

/** Follows the pointers that are down; two of them zoom and move the view. */
export function createPinch(editor: Editor): Pinch {
  const pointers = new Map<number, Point>();
  let start: { distance: number; zoom: number; world: Point } | null = null;

  const measure = (): { distance: number; middle: Point } => {
    const [a, b] = [...pointers.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  return {
    press(id, at) {
      pointers.set(id, at);
      if (pointers.size !== 2) return false;
      const { distance, middle } = measure();
      start = { distance, zoom: editor.view.zoom, world: screenToWorld(editor.view, middle.x, middle.y) };
      return true;
    },
    move(id, at) {
      if (pointers.has(id)) pointers.set(id, at());
      if (!start || pointers.size < 2) return false;
      const { distance, middle } = measure();
      zoomTo(editor, start.zoom * (start.distance > 0 ? distance / start.distance : 1), start.world, middle);
      return true;
    },
    release(id) {
      pointers.delete(id);
      if (pointers.size < 2) start = null;
    },
  };
}

export function attachWheel(editor: Editor, viewport: HTMLElement): void {
  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const { x, y } = screenPoint(viewport, event);
        zoomAt(editor, Math.exp(-event.deltaY * 0.0025), x, y);
        return;
      }
      editor.view.panX -= event.deltaX;
      editor.view.panY -= event.deltaY;
      editor.emit();
    },
    { passive: false },
  );
}
