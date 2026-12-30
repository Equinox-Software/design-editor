// The size of a layer on its own: its padding, its limits, and what it takes to
// hug its content.

import { sum } from "../../shared/numbers.ts";
import { textOfNode, type DesignNode, type SizingMode, type StackLayout } from "../design/model.ts";
import { DEFAULT_LINE_HEIGHT, estimateTextWidth, wrapText } from "../design/text-metrics.ts";
import { breakLines } from "./row-wrapping.ts";

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Per-side padding of a stack, falling back to its uniform `pad`. */
export function stackPadding(stack: StackLayout): Padding {
  const base = stack.pad;
  return {
    top: stack.padTop ?? base,
    right: stack.padRight ?? base,
    bottom: stack.padBottom ?? base,
    left: stack.padLeft ?? base,
  };
}

export function sizeMode(node: DesignNode, axis: "x" | "y"): SizingMode {
  return node.sizing?.[axis] ?? "fixed";
}

function clamp(value: number, min: number | undefined, max: number | undefined): number {
  let size = value;
  if (min !== undefined) size = Math.max(size, 0, min);
  if (max !== undefined) size = Math.min(size, Math.max(min ?? 0, max));
  return size;
}

export const clampWidth = (node: DesignNode, width: number): number => clamp(width, node.minW, node.maxW);
export const clampHeight = (node: DesignNode, height: number): number => clamp(height, node.minH, node.maxH);

/** Applies min/max width and height constraints to a proposed size. */
export const constrainSize = (node: DesignNode, width: number, height: number): { w: number; h: number } => ({
  w: clampWidth(node, width),
  h: clampHeight(node, height),
});

/** Natural width when a layer hugs its content. */
export function hugWidth(node: DesignNode): number {
  if (node.type === "text") {
    const lines = textOfNode(node).split("\n");
    const width = Math.max(0, ...lines.map((line) => estimateTextWidth(line, node.fontSize, node.fontWeight, node.letterSpacing ?? 0)));
    return clampWidth(node, Math.max(1, width));
  }
  if (node.type === "frame" && node.stack) return clampWidth(node, Math.max(1, stackHugWidth(node, node.stack)));
  if (node.type === "frame" && node.children.length > 0) {
    const right = Math.max(
      ...node.children.filter((child) => child.visible).map((child) => child.x + (sizeMode(child, "x") === "hug" ? hugWidth(child) : child.w)),
      1,
    );
    return clampWidth(node, right);
  }
  return clampWidth(node, node.w);
}

function stackHugWidth(node: DesignNode, stack: StackLayout): number {
  const pad = stackPadding(stack);
  const children = node.children.filter((child) => child.visible);
  if (children.length === 0) return pad.left + pad.right;
  const widths = children.map((child) => {
    const mode = sizeMode(child, "x");
    return mode === "hug" ? hugWidth(child) : mode === "fill" ? child.w : clampWidth(child, child.w);
  });
  const inner = stack.dir === "row" && !stack.wrap ? sum(widths) + stack.gap * (children.length - 1) : Math.max(...widths);
  return inner + pad.left + pad.right;
}

/** Natural height when a layer hugs its content at a given width. */
export function hugHeight(node: DesignNode, width: number): number {
  const w = Math.max(1, width);
  if (node.type === "text") {
    const lines = wrapText(textOfNode(node), w, node.fontSize, node.fontWeight);
    const lineHeight = node.lineHeight ?? DEFAULT_LINE_HEIGHT;
    return clampHeight(node, Math.max(1, lines.length * node.fontSize * lineHeight));
  }
  if (node.type === "frame" && node.stack) return clampHeight(node, stackHugHeight(node, node.stack, w));
  if (node.type === "frame" && node.children.length > 0) {
    const bottom = Math.max(
      ...node.children.filter((child) => child.visible).map((child) => child.y + (sizeMode(child, "y") === "hug" ? hugHeight(child, child.w) : child.h)),
      1,
    );
    return clampHeight(node, bottom);
  }
  return clampHeight(node, node.h);
}

function stackHugHeight(node: DesignNode, stack: StackLayout, width: number): number {
  const pad = stackPadding(stack);
  const innerW = Math.max(1, width - pad.left - pad.right);
  const children = node.children.filter((child) => child.visible);
  if (children.length === 0) return Math.max(1, pad.top + pad.bottom);
  const isColumn = stack.dir === "column";
  const widths = children.map((child) => {
    const mode = sizeMode(child, "x");
    if (mode === "hug") return Math.min(innerW, hugWidth(child));
    if (mode === "fill") return isColumn ? innerW : Math.min(innerW, Math.max(1, child.w));
    return clampWidth(child, child.w);
  });
  const heights = children.map((child, index) => (sizeMode(child, "y") === "hug" ? hugHeight(child, widths[index]) : clampHeight(child, child.h)));
  if (isColumn) return pad.top + pad.bottom + sum(heights) + stack.gap * (children.length - 1);
  if (!stack.wrap) return pad.top + pad.bottom + Math.max(...heights);
  const lines = breakLines(widths, innerW, stack.gap).map((line) => Math.max(...line.map((index) => heights[index])));
  return pad.top + pad.bottom + (sum(lines) + stack.gap * (lines.length - 1));
}
