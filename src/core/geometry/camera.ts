// The part of the canvas that is in view.

import { type Bounds, boundsOf } from "./box.ts";
import type { DesignDoc } from "../design/model.ts";
import type { LayoutEntry } from "./layout.ts";

/** Camera of the canvas: zoom and pan in screen pixels. */
export interface View {
  zoom: number;
  panX: number;
  panY: number;
}

/** The camera that centers a box in a viewport, as large as the margin and the zoom limit allow. */
export function fitBounds(box: Bounds, viewportW: number, viewportH: number, margin: number, maxZoom: number): View {
  const zoom = Math.max(0.05, Math.min((viewportW - margin * 2) / box.w, (viewportH - margin * 2) / box.h, maxZoom));
  return {
    zoom,
    panX: (viewportW - box.w * zoom) / 2 - box.x * zoom,
    panY: (viewportH - box.h * zoom) / 2 - box.y * zoom,
  };
}

/** Fit the whole document into the viewport with padding. */
export function fitView(doc: DesignDoc, layout: Map<string, LayoutEntry>, viewportW: number, viewportH: number): View {
  const box = doc.root.length > 0 ? boundsOf([...layout.values()]) : null;
  return box ? fitBounds(box, viewportW, viewportH, 80, 1.5) : { zoom: 1, panX: 48, panY: 48 };
}
