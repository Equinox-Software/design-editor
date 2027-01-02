// The screens a change of a design touched, and pictures of them with the changed layers framed.

import { findNode } from "../../core/design/tree.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import type { Comparison, LayerChange, ScreenChange } from "../../core/editing/compare.ts";
import { computeLayout } from "../../core/geometry/layout.ts";
import { type PictureMark, renderMockPng, type RenderPngOptions, type RenderPngResult } from "../raster/raster.ts";

/** Dark enough to be seen on light screens, and bright enough for dark ones. */
const COLORS = { added: "#16A34A", removed: "#DC2626", changed: "#EA580C" } as const;
/** Space between a layer and the line around it. */
const DISTANCE = 3;

/** Screens that were added, removed or changed, and those that look different because a color did. */
export function touchedScreens({ screens, tokens }: Comparison): ScreenChange[] {
  const names = tokens.map(({ name }) => `"@${name}"`);
  const usesChanged = (node: DesignNode | null): boolean => {
    const text = names.length > 0 ? JSON.stringify(node) : "";
    return names.some((name) => text.includes(name));
  };
  return screens.filter((screen) => screen.kind !== "same" || usesChanged(screen.after));
}

function marksOn(doc: DesignDoc, screen: DesignNode, layers: readonly LayerChange[], side: "before" | "after"): PictureMark[] {
  const layout = computeLayout(doc);
  const frame = layout.get(screen.id)!;
  return layers.flatMap((change) => {
    const node = change[side];
    const box = node && node.id !== screen.id && findNode([screen], node.id) ? layout.get(node.id) : undefined;
    if (!box) return [];
    const x = Math.max(frame.x, box.x - DISTANCE);
    const y = Math.max(frame.y, box.y - DISTANCE);
    const w = Math.min(frame.x + frame.w, box.x + box.w + DISTANCE) - x;
    const h = Math.min(frame.y + frame.h, box.y + box.h + DISTANCE) - y;
    return w > 0 && h > 0 ? [{ x, y, w, h, color: COLORS[change.kind] }] : [];
  });
}

/** Draws one side of changed screens beside each other; null when it has none of them. */
export function drawTouched(
  doc: DesignDoc,
  screens: readonly ScreenChange[],
  side: "before" | "after",
  options: RenderPngOptions = {},
): RenderPngResult | null {
  const shown = screens.flatMap((screen) => {
    const node = screen[side];
    return node?.type === "frame" ? [{ node, layers: screen.layers }] : [];
  });
  if (shown.length === 0) return null;
  const marks = shown.flatMap(({ node, layers }) => marksOn(doc, node, layers, side));
  return renderMockPng(
    doc,
    shown.map(({ node }) => ({ frameId: node.id })),
    { padding: 0, ...options, marks },
  );
}
