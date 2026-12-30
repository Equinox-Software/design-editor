// Asking for the menu of the canvas.

import type { Editor } from "../../core/editing/state.ts";
import { attachContextMenu } from "../../ui/context-menu.ts";
import { type Point, pointerPlace, worldToScreen } from "../coordinates.ts";
import { pickLayer } from "./pick-layer.ts";
import { layerAt, layersAt } from "./tools.ts";

/** What a menu of the canvas was opened on. */
export interface MenuContext {
  world: Point;
  /** All layers there, the topmost first. */
  under: string[];
}

export interface MenuHooks {
  /** Opens the menu for the selection at a point of the window. */
  contextMenu(x: number, y: number, at?: MenuContext): void;
}

/** `asked` runs first, also where no menu opens. */
export function attachCanvasMenu(editor: Editor, viewport: HTMLElement, hooks: MenuHooks, asked: () => void): void {
  const openAtSelection = (): void => {
    const entry = editor.layout().get(editor.selectedIds()[0]);
    const { left, top, width, height } = viewport.getBoundingClientRect();
    const at = entry ? worldToScreen(editor.view, entry.x + entry.node.w / 2, entry.y + entry.node.h / 2) : { x: width / 2, y: height / 2 };
    hooks.contextMenu(left + at.x, top + at.y);
  };

  attachContextMenu(viewport, (place) => {
    asked();
    if (editor.readOnly) return;
    if (!place) {
      openAtSelection();
      return;
    }
    const { world } = pointerPlace(editor, viewport, place);
    const hit = pickLayer(editor, layerAt(editor, world));
    if (!hit) editor.clearSelection();
    else if (!editor.selection.has(hit.node.id)) editor.select([hit.node.id]);
    hooks.contextMenu(place.clientX, place.clientY, { world, under: layersAt(editor, world) });
  });
}
