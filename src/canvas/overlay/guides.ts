// Lines and numbers that help to place a layer.

import type { LayoutEntry } from "../../core/geometry/layout.ts";
import { m } from "../../paraglide/messages.js";
import type { RenderOptions } from "../render-options.ts";
import { type OverlayPainter, place, placeBox, setData, setText, setTitle } from "./painter.ts";
import { selectedEntries } from "./selection.ts";

/** What the dragged layer snapped to. */
export function drawGuides(painter: OverlayPainter, { guides = [] }: RenderOptions): void {
  guides.forEach(({ axis, at, from, to }, index) => {
    const line = painter.element(`guide:${index}`, "absolute bg-error");
    const isVertical = axis === "x";
    const start = isVertical ? painter.at(at, from) : painter.at(from, at);
    const length = (to - from) * painter.view.zoom;
    placeBox(line, { ...start, w: isVertical ? 1 : length, h: isVertical ? length : 1 });
  });
}

/** Lines people placed themselves. They span the viewport and carry their coordinate on a small label. */
export function drawRulerGuides(painter: OverlayPainter, { rulerGuides = [] }: RenderOptions): void {
  for (const guide of rulerGuides) {
    const isVertical = guide.axis === "x";
    const at = isVertical ? painter.at(guide.at, 0).x : painter.at(0, guide.at).y;
    const line = painter.element(
      `ruler:${guide.id}`,
      `ruler-guide absolute pointer-events-auto bg-primary opacity-65 hover:opacity-100 ${isVertical ? "cursor-ew-resize" : "cursor-ns-resize"}`,
    );
    setData(line, "guideId", guide.id);
    setTitle(line, (isVertical ? m.canvas_guide_vertical : m.canvas_guide_horizontal)({ at: Math.round(guide.at) }));
    Object.assign(
      line.style,
      isVertical ? { left: `${at}px`, top: "0", width: "1px", height: "100%" } : { left: "0", top: `${at}px`, width: "100%", height: "1px" },
    );

    const label = painter.element(
      `ruler-label:${guide.id}`,
      "absolute pointer-events-none z-2 py-0.5 px-1.25 rounded-sm bg-primary text-primary-content font-mono text-xs font-semibold leading-[1.2] tabular-nums shadow-pin",
    );
    setData(label, "guideId", guide.id);
    setText(label, String(Math.round(guide.at)));
    if (isVertical) place(label, at + 4, 12);
    else place(label, 12, at + 4);
  }
}

/** Distances to what is around the dragged layer. */
export function drawMeasurements(painter: OverlayPainter, { measurements = [] }: RenderOptions): void {
  measurements.forEach(({ axis, at, from, to, label: distance }, index) => {
    const isHorizontal = axis === "x";
    const start = isHorizontal ? painter.at(from, at) : painter.at(at, from);
    const end = isHorizontal ? painter.at(to, at) : painter.at(at, to);
    const line = painter.element(`measure:${index}:line`, "measure-line absolute bg-[color:#d9480f] pointer-events-none");
    placeBox(line, {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w: isHorizontal ? Math.abs(end.x - start.x) : 1,
      h: isHorizontal ? 1 : Math.abs(end.y - start.y),
    });
    const label = painter.element(
      `measure:${index}:label`,
      "measure-label absolute -translate-x-1/2 -translate-y-1/2 bg-[color:#d9480f] text-white text-xs font-semibold leading-none py-0.75 px-1.25 rounded-sm whitespace-nowrap pointer-events-none tabular-nums",
    );
    setText(label, `${distance} px`);
    place(label, (start.x + end.x) / 2, (start.y + end.y) / 2);
  });
}

/** Place and size of the dragged layer, above it. */
export function drawDragReadout(painter: OverlayPainter, options: RenderOptions, layout: Map<string, LayoutEntry>): void {
  if (!options.dragReadout) return;
  const { x, y, w, h } = options.dragReadout;
  const readout = painter.element(
    "drag-readout",
    "drag-readout absolute -translate-x-1/2 text-xs font-semibold leading-none py-0.75 px-1.25 rounded-sm whitespace-nowrap pointer-events-none tabular-nums -translate-y-full bg-base-content text-inverse",
  );
  setText(readout, `${Math.round(x)}, ${Math.round(y)} · ${Math.round(w)} × ${Math.round(h)}`);
  const [first] = selectedEntries(options, layout);
  if (!first) return;
  const at = painter.at(first.x, first.y);
  place(readout, at.x, Math.max(4, at.y - 26));
}
