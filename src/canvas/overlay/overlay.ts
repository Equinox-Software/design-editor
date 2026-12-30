// Everything the editor draws over the design, in the order it lies on it.

import type { LayoutEntry } from "../../core/geometry/layout.ts";
import type { View } from "../../core/geometry/camera.ts";
import type { RenderOptions } from "../render-options.ts";
import { drawDragReadout, drawGuides, drawMeasurements, drawRulerGuides } from "./guides.ts";
import { drawComments, drawFocusRings, drawMarquee, drawTags } from "./marks.ts";
import { OverlayPainter } from "./painter.ts";
import { drawCrop, drawDrop, drawHover, drawSelection } from "./selection.ts";

type Part = (painter: OverlayPainter, options: RenderOptions, layout: Map<string, LayoutEntry>) => void;

const PARTS: readonly Part[] = [
  drawHover,
  drawSelection,
  drawCrop,
  drawTags,
  drawDrop,
  drawGuides,
  drawRulerGuides,
  drawFocusRings,
  drawMeasurements,
  drawDragReadout,
  drawMarquee,
  drawComments,
];

export class Overlay {
  private readonly painter: OverlayPainter;

  constructor(element: HTMLElement) {
    this.painter = new OverlayPainter(element);
  }

  render(layout: Map<string, LayoutEntry>, view: View, options: RenderOptions): void {
    this.painter.begin(view);
    for (const draw of PARTS) draw(this.painter, options, layout);
    this.painter.finish();
  }
}
