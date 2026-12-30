// Places in the viewport and on the canvas.

import type { Editor } from "../core/editing/state.ts";
import { screenToWorld } from "./canvas.ts";

export interface Point {
  x: number;
  y: number;
}

/** Where a pointer is in the viewport, and which place of the canvas is there. */
export interface PointerPlace {
  screen: Point;
  world: Point;
}

export function screenPoint(viewport: HTMLElement, event: { clientX: number; clientY: number }): Point {
  const rect = viewport.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

export function pointerPlace(editor: Editor, viewport: HTMLElement, event: { clientX: number; clientY: number }): PointerPlace {
  const screen = screenPoint(viewport, event);
  return { screen, world: screenToWorld(editor.view, screen.x, screen.y) };
}
