// Draws one layer or screen of a design on its own, outside the canvas.

import type { DesignDoc, DesignNode } from "../core/design/model.ts";
import { computeLayout, type LayoutEntry } from "../core/geometry/layout.ts";
import { renderCanvas } from "./canvas.ts";
import type { Look } from "../core/components/looks.ts";

export interface ScreenPicture {
  element: HTMLElement;
  draw(doc: DesignDoc, node: DesignNode, scale: number, look?: Look): Map<string, LayoutEntry>;
}

export function createScreenPicture(): ScreenPicture {
  const element = document.createElement("div");
  element.className =
    "relative overflow-hidden pointer-events-none [.history-picture_&]:relative [.history-picture_&]:overflow-hidden [.history-picture_&]:rounded-sm [.history-picture_&]:ring [.history-picture_&]:ring-base-300";
  const world = document.createElement("div");
  world.className = "preview-world absolute inset-0 origin-top-left [&_.node[data-jf]]:after:hidden!";
  element.appendChild(world);
  const refs = { viewport: document.createElement("div"), world, overlay: document.createElement("div") };
  return {
    element,
    draw: (doc, node, scale, look) => {
      const page: DesignDoc = { ...doc, comments: [], root: [{ ...node, x: 0, y: 0, visible: true }] };
      const layout = computeLayout(page);
      element.style.width = `${node.w * scale}px`;
      element.style.height = `${node.h * scale}px`;
      renderCanvas(
        refs,
        page,
        layout,
        { zoom: scale, panX: 0, panY: 0 },
        { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: false, look },
      );
      return layout;
    },
  };
}
