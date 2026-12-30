// How large the design is shown.

import type { Editor } from "../core/editing/state.ts";
import { type Point, screenToWorld } from "./coordinates.ts";

const SMALLEST = 0.05;
const LARGEST = 4;

/** Zooms so that a place of the canvas lies at a point of the screen. */
export function zoomTo(editor: Editor, zoom: number, world: Point, screen: Point): void {
  const { view } = editor;
  view.zoom = Math.min(LARGEST, Math.max(SMALLEST, zoom));
  view.panX = screen.x - world.x * view.zoom;
  view.panY = screen.y - world.y * view.zoom;
  editor.emit();
}

/** Zooms keeping the world point under (screenX, screenY) fixed. */
export function zoomAt(editor: Editor, factor: number, screenX: number, screenY: number): void {
  zoomTo(editor, editor.view.zoom * factor, screenToWorld(editor.view, screenX, screenY), { x: screenX, y: screenY });
}

/** Shows the design at its real size. */
export function resetZoom(editor: Editor): void {
  editor.view.zoom = 1;
  editor.emit();
}
