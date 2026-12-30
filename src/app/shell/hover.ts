// Marks the layer under the pointer.

import { screenToWorld } from "../../canvas/coordinates.ts";
import { pickLayer } from "../../canvas/input/pick-layer.ts";
import type { Editor } from "../../core/editing/state.ts";
import { hitTest } from "../../core/geometry/hit-test.ts";

export function attachHover(editor: Editor, viewport: HTMLElement, paint: () => void): void {
  let frame = 0;
  let point: { x: number; y: number } | null = null;

  const hover = (id: string | null): void => {
    if (id === editor.hoverId) return;
    editor.hoverId = id;
    paint();
  };

  viewport.addEventListener("pointermove", (event) => {
    if (event.buttons !== 0) return;
    const rect = viewport.getBoundingClientRect();
    point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (!point) return;
      const world = screenToWorld(editor.view, point.x, point.y);
      hover(pickLayer(editor, hitTest(editor.layout(), editor.doc, world.x, world.y))?.node.id ?? null);
    });
  });
  viewport.addEventListener("pointerleave", () => hover(null));
}
