// How a layer reacts when its parent gets another size: its own `resize` rule,
// else what its place in the parent suggests.

import type { DesignNode, ResizeRule } from "../design/model.ts";
import { bottom, right } from "./box.ts";

/** Share of the parent's size from which a layer counts as filling it. */
export const STRETCH_SHARE = 0.6;

const CENTER_TOLERANCE = 2;

export function isBox(node: DesignNode): boolean {
  return node.type === "frame" || node.type === "rect" || node.type === "image";
}

export function canStretch(node: DesignNode): boolean {
  return isBox(node) || node.type === "text";
}

export function horizontalRule(parentWidth: number, child: DesignNode): NonNullable<ResizeRule["x"]> {
  if (child.resize?.x) return child.resize.x;
  const before = child.x;
  const after = parentWidth - right(child);
  const mode = child.sizing?.x;
  if (mode === "fill") return "stretch";
  if (mode === "hug" || mode === "fixed") {
    if (Math.abs(before - after) <= CENTER_TOLERANCE) return "center";
    return after < before ? "right" : "left";
  }
  if (before <= 0 && after <= 0 && canStretch(child)) return "stretch";
  if (before < 0 || after < 0) return "left";
  if (canStretch(child) && child.w >= parentWidth * STRETCH_SHARE) return "stretch";
  if (Math.abs(before - after) <= CENTER_TOLERANCE) return "center";
  return after < before ? "right" : "left";
}

export function verticalRule(parentHeight: number, child: DesignNode): NonNullable<ResizeRule["y"]> {
  if (child.resize?.y) return child.resize.y;
  const after = parentHeight - bottom(child);
  const mode = child.sizing?.y;
  if (mode === "fill") return "stretch";
  if (mode === "hug" || mode === "fixed") {
    if (Math.abs(after) <= 1) return "bottom";
    if (Math.abs(child.y - after) <= CENTER_TOLERANCE) return "center";
    return "top";
  }
  if (Math.abs(after) <= 1) return isBox(child) && child.y <= parentHeight / 2 ? "stretch" : "bottom";
  if (child.y < 0 || Math.abs(child.y - after) > CENTER_TOLERANCE) return "top";
  return isBox(child) && child.h >= parentHeight * STRETCH_SHARE ? "stretch" : "center";
}
