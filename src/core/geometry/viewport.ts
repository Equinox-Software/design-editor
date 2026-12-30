// Viewports for previewing a screen at another size. Layers follow their
// `resize` rules; where a layer has none, its reaction is inferred from where
// it sits in its parent. Pure data, no DOM.
//
// A screen is adapted in two passes: widths first, from the top down, which
// wraps rows and text and lets the content decide the new height, then the
// height that is left over in the viewport.

import type { Device, DesignNode } from "../design/model.ts";
import { DEFAULT_DEVICES, type DeviceSize } from "../design/devices.ts";
import { type CountLines, estimateLines } from "../design/text-metrics.ts";
import { adaptHeight } from "./adapt-height.ts";
import { adaptWidth } from "./adapt-width.ts";

/** "design", "all", "custom" or the id of a device. */
export type ViewportId = string;

export interface Size {
  w: number;
  h: number;
}

export interface ViewportPreset {
  id: ViewportId;
  label: string;
  /** Null keeps the size the screen was drawn at. */
  size: Size | null;
}

const DESIGN: ViewportPreset = { id: "design", label: "Design", size: null };

/** The size a screen was drawn at, then every device. */
export const viewports = (list: readonly DeviceSize[] = DEFAULT_DEVICES): ViewportPreset[] => [
  DESIGN,
  ...list.map(({ id, label, w, h }) => ({ id, label, size: { w, h } })),
];

export const CUSTOM_WIDTH = { min: 280, max: 1920 } as const;

/** A viewport of any width, as tall as the usual device of that width. */
export function customViewport(width: number): ViewportPreset {
  const w = Math.round(Math.min(CUSTOM_WIDTH.max, Math.max(CUSTOM_WIDTH.min, width)));
  const like = DEFAULT_DEVICES.find((device) => device.id === deviceOf(w))!;
  return { id: "custom", label: "Custom", size: { w, h: like.h } };
}

export function deviceOf(width: number): Device {
  if (width < 600) return "phone";
  return width < 1024 ? "tablet" : "desktop";
}

/** Copy of a node at another size, its children following. Ids are kept. */
export function resizeNode(node: DesignNode, w: number, h: number, device: Device | null = deviceOf(w), lines: CountLines = estimateLines): DesignNode {
  return adaptHeight(adaptWidth(node, w, { device, lines, hidden: new WeakMap() }), h);
}

/** The screen as it looks in a viewport, at the origin. Taller content stays, to be scrolled. */
export function fitScreen(frame: DesignNode, viewport: Pick<ViewportPreset, "size">, lines: CountLines = estimateLines): DesignNode {
  if (!viewport.size) return { ...frame, x: 0, y: 0 };
  const { w, h } = viewport.size;
  const wide = adaptWidth(frame, w, { device: deviceOf(w), lines, hidden: new WeakMap() });
  return { ...adaptHeight(wide, Math.max(wide.h, h)), x: 0, y: 0, radius: 0 };
}
