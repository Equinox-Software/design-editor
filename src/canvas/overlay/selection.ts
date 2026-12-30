// Outlines and handles of the layers people work on.

import type { Bounds } from "../../core/geometry/box.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import type { RenderOptions } from "../render-options.ts";
import { type OverlayPainter, place, setData, setText } from "./painter.ts";

type Layout = Map<string, LayoutEntry>;

const CORNERS = ["nw", "ne", "se", "sw"] as const;
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type Handle = (typeof HANDLES)[number];

const RESIZE_CURSORS: Record<Handle, string> = {
  nw: "cursor-nwse-resize",
  n: "cursor-ns-resize",
  ne: "cursor-nesw-resize",
  e: "cursor-ew-resize",
  se: "cursor-nwse-resize",
  s: "cursor-ns-resize",
  sw: "cursor-nesw-resize",
  w: "cursor-ew-resize",
};

export const selectedEntries = (options: RenderOptions, layout: Layout): LayoutEntry[] =>
  options.selection.map((id) => layout.get(id)).filter((entry) => entry !== undefined);

export function drawHover(painter: OverlayPainter, { hoverId, selection }: RenderOptions, layout: Layout): void {
  const entry = hoverId && !selection.includes(hoverId) ? layout.get(hoverId) : undefined;
  if (entry) painter.box("hover", entry, "hover-box absolute outline outline-primary/50");
}

function placeHandle(painter: OverlayPainter, dot: HTMLElement, { x, y, w, h }: Bounds, handle: Handle): void {
  const { zoom } = painter.view;
  const from = painter.at(x, y);
  const across = handle.includes("w") ? 0 : handle.includes("e") ? w * zoom : (w * zoom) / 2;
  const down = handle.includes("n") ? 0 : handle.includes("s") ? h * zoom : (h * zoom) / 2;
  place(dot, from.x + across, from.y + down);
}

function drawHandles(painter: OverlayPainter, entry: LayoutEntry): void {
  const { id } = entry.node;
  for (const handle of HANDLES) {
    const dot = painter.element(
      `handle:${id}:${handle}`,
      `handle absolute size-2 -translate-x-1/2 -translate-y-1/2 bg-handle border-[1.5px] border-primary rounded-xs pointer-events-auto after:absolute after:-inset-1 pointer-coarse:size-3.5 pointer-coarse:after:-inset-2.5 ${RESIZE_CURSORS[handle]}`,
    );
    placeHandle(painter, dot, entry, handle);
    setData(dot, "handle", handle);
    setData(dot, "id", id);
  }
}

function drawSize(painter: OverlayPainter, { x, y, w, h }: LayoutEntry): void {
  const label = painter.element(
    "size-label",
    "size-label absolute py-px px-1.25 rounded-sm bg-primary text-primary-content text-xs whitespace-nowrap pointer-events-none",
  );
  setText(label, `${Math.round(w)} × ${Math.round(h)}`);
  const at = painter.at(x, y);
  place(label, at.x, at.y + h * painter.view.zoom + 6);
}

/** An outline for each layer, and handles for a single one that can be resized. */
export function drawSelection(painter: OverlayPainter, options: RenderOptions, layout: Layout): void {
  const selected = selectedEntries(options, layout);
  for (const entry of selected) painter.box(`sel:${entry.node.id}`, entry, "sel-box absolute outline-[1.5px] outline-primary -outline-offset-1");
  if (selected.length !== 1 || selected[0].node.locked || options.editingId || options.readOnly || options.cropId) return;
  drawHandles(painter, selected[0]);
  drawSize(painter, selected[0]);
}

/** The part of a picture that is shown, with a handle at each corner. */
export function drawCrop(painter: OverlayPainter, { cropId, readOnly }: RenderOptions, layout: Layout): void {
  const entry = cropId && !readOnly ? layout.get(cropId) : undefined;
  if (entry?.node.type !== "image") return;
  const crop = entry.node.imageCrop ?? { x: 0, y: 0, w: 1, h: 1 };
  const box = { x: entry.x + crop.x * entry.w, y: entry.y + crop.y * entry.h, w: crop.w * entry.w, h: crop.h * entry.h };
  painter.box("crop-box", box, "absolute outline-[1.5px] outline-dashed outline-primary bg-primary/8 pointer-events-none");
  for (const corner of CORNERS) {
    const dot = painter.element(
      `crop-handle:${corner}`,
      `crop-handle absolute size-3 -translate-x-1/2 -translate-y-1/2 bg-handle border-2 border-primary rounded-full pointer-events-auto shadow-[0_1px_3px_rgba(0,0,0,0.25)] ${RESIZE_CURSORS[corner]}`,
    );
    placeHandle(painter, dot, box, corner);
    setData(dot, "cropHandle", corner);
    setData(dot, "id", entry.node.id);
  }
}

/** Where the dragged layers go when they are let go. */
export function drawDrop(painter: OverlayPainter, { drop }: RenderOptions, layout: Layout): void {
  if (!drop) return;
  const target = drop.parentId ? layout.get(drop.parentId) : undefined;
  if (target) painter.box("drop-box", target, "absolute outline-2 outline-primary bg-primary/8");
  if (drop.line) painter.box("drop-line", drop.line, "absolute outline-[1.5px] outline-primary");
}
