// Places in the viewport and on the canvas, and the way from one to the other.

import type { Editor } from "../core/editing/state.ts";
import type { View } from "../core/geometry/camera.ts";

export interface Point {
  x: number;
  y: number;
}

/** Where a pointer is in the viewport, and which place of the canvas is there. */
export interface PointerPlace {
  screen: Point;
  world: Point;
}

export function worldToScreen(view: View, x: number, y: number): Point {
  return { x: x * view.zoom + view.panX, y: y * view.zoom + view.panY };
}

export function screenToWorld(view: View, x: number, y: number): Point {
  return { x: (x - view.panX) / view.zoom, y: (y - view.panY) / view.zoom };
}

export function screenPoint(viewport: HTMLElement, event: { clientX: number; clientY: number }): Point {
  const rect = viewport.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

export function pointerPlace(editor: Editor, viewport: HTMLElement, event: { clientX: number; clientY: number }): PointerPlace {
  const screen = screenPoint(viewport, event);
  return { screen, world: screenToWorld(editor.view, screen.x, screen.y) };
}
