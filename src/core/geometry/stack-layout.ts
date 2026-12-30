// Where a stack puts its children.

import { sum } from "../../shared/numbers.ts";
import type { DesignNode, StackAlign, StackLayout } from "../design/model.ts";
import type { Bounds } from "./box.ts";
import { breakLines } from "./row-wrapping.ts";
import { clampHeight, clampWidth, hugHeight, hugWidth, type Padding, sizeMode, stackPadding } from "./sizing.ts";

/** A stack with the room that is left inside its padding. */
interface OpenStack {
  stack: StackLayout;
  align: StackAlign;
  pad: Padding;
  innerW: number;
  innerH: number;
  /** The visible children, in order. */
  children: DesignNode[];
}

type Place = (child: DesignNode, box: Bounds) => void;

/** Where things of these sizes start along the stack, as it justifies them. */
function distribute({ gap, justify }: StackLayout, sizes: readonly number[], available: number): number[] {
  const free = Math.max(0, available - sum(sizes) - gap * Math.max(0, sizes.length - 1));
  const step = justify === "between" && sizes.length > 1 ? gap + free / (sizes.length - 1) : gap;
  let cursor = justify === "center" ? free / 2 : justify === "end" ? free : 0;
  return sizes.map((size) => {
    const offset = cursor;
    cursor += size + step;
    return offset;
  });
}

/** How far across the stack a child starts when this much room is left beside it. */
const alignOffset = (align: StackAlign, free: number): number => (align === "center" ? free / 2 : align === "end" ? free : 0);

function placeColumn({ stack, align, pad, innerW, innerH, children }: OpenStack, place: Place): void {
  const widths = children.map((child) => {
    const mode = sizeMode(child, "x");
    if (mode === "hug") return clampWidth(child, Math.min(innerW, hugWidth(child)));
    return clampWidth(child, mode === "fill" || align === "stretch" ? innerW : child.w);
  });
  const fills = children.filter((child) => sizeMode(child, "y") === "fill").length;
  const heights = children.map((child, index) => {
    const mode = sizeMode(child, "y");
    if (mode === "fill") return 0;
    return mode === "hug" ? hugHeight(child, widths[index]) : clampHeight(child, child.h);
  });
  if (fills > 0) {
    const share = Math.max(1, (innerH - sum(heights) - stack.gap * (children.length - 1)) / fills);
    children.forEach((child, index) => {
      if (sizeMode(child, "y") === "fill") heights[index] = clampHeight(child, share);
    });
  }
  const offsets = distribute(stack, heights, innerH);
  children.forEach((child, index) => {
    const w = widths[index];
    place(child, { x: pad.left + alignOffset(align, innerW - w), y: pad.top + offsets[index], w, h: heights[index] });
  });
}

function placeRow({ stack, align, pad, innerW, innerH, children }: OpenStack, place: Place): void {
  const fills = children.filter((child) => sizeMode(child, "x") === "fill").length;
  const widths = children.map((child) => {
    const mode = sizeMode(child, "x");
    if (mode === "fill") return 0;
    return clampWidth(child, mode === "hug" ? hugWidth(child) : child.w);
  });
  if (fills > 0) {
    const share = Math.max(1, (innerW - sum(widths) - stack.gap * (children.length - 1)) / fills);
    children.forEach((child, index) => {
      if (sizeMode(child, "x") === "fill") widths[index] = clampWidth(child, share);
    });
  }
  const offsets = distribute(stack, widths, innerW);
  children.forEach((child, index) => {
    const mode = sizeMode(child, "y");
    const w = widths[index];
    const h = mode === "hug" ? hugHeight(child, w) : clampHeight(child, mode === "fill" || align === "stretch" ? innerH : child.h);
    place(child, { x: pad.left + offsets[index], y: pad.top + alignOffset(align, innerH - h), w, h });
  });
}

function placeWrappingRow(open: OpenStack, place: Place): void {
  const { stack, pad, innerW, children } = open;
  const widths = children.map((child) => clampWidth(child, Math.min(innerW, sizeMode(child, "x") === "hug" ? hugWidth(child) : Math.max(1, child.w))));
  let y = pad.top;
  for (const line of breakLines(widths, innerW, stack.gap)) {
    const lineChildren = line.map((index) => children[index]);
    const lineWidths = line.map((index) => widths[index]);
    y += placeLine(open, lineChildren, lineWidths, y, place) + stack.gap;
  }
}

/** Places one line of a wrapping row and answers its height. */
function placeLine({ stack, align, pad, innerW }: OpenStack, children: DesignNode[], widths: number[], top: number, place: Place): number {
  const fills = children.filter((child) => sizeMode(child, "x") === "fill").length;
  if (fills > 0) {
    const fixed = children.reduce((total, child, index) => total + (sizeMode(child, "x") === "fill" ? 0 : widths[index]), 0);
    const share = Math.max(1, (innerW - stack.gap * (children.length - 1) - fixed) / fills);
    children.forEach((child, index) => {
      if (sizeMode(child, "x") === "fill") widths[index] = share;
    });
  }
  const heights = children.map((child, index) => (sizeMode(child, "y") === "hug" ? hugHeight(child, widths[index]) : clampHeight(child, child.h)));
  const lineHeight = Math.max(...heights);
  const offsets = distribute(stack, widths, innerW);
  children.forEach((child, index) => {
    const mode = sizeMode(child, "y");
    const h = mode === "fill" || (align === "stretch" && mode !== "hug") ? lineHeight : heights[index];
    place(child, { x: pad.left + offsets[index], y: top + alignOffset(align, lineHeight - h), w: widths[index], h });
  });
  return lineHeight;
}

/** Resolves the local box of every child of a stack, honouring sizing, alignment and justification. */
export function stackChildBoxes(parent: DesignNode, width: number, height: number): Map<string, Bounds> {
  const boxes = new Map<string, Bounds>();
  const stack = parent.stack!;
  const pad = stackPadding(stack);
  for (const child of parent.children)
    if (!child.visible) boxes.set(child.id, { x: pad.left, y: pad.top, w: clampWidth(child, child.w), h: clampHeight(child, child.h) });
  const children = parent.children.filter((child) => child.visible);
  if (children.length === 0) return boxes;
  const open: OpenStack = {
    stack,
    align: stack.align ?? "start",
    pad,
    innerW: Math.max(1, width - pad.left - pad.right),
    innerH: Math.max(1, height - pad.top - pad.bottom),
    children,
  };
  const place: Place = (child, box) => void boxes.set(child.id, box);
  if (stack.dir === "column") placeColumn(open, place);
  else if (stack.wrap) placeWrappingRow(open, place);
  else placeRow(open, place);
  return boxes;
}

/** Local position of each child inside a parent, honouring its stack layout. */
export function childPositions(parent: DesignNode): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (!parent.stack) {
    for (const child of parent.children) positions.set(child.id, { x: child.x, y: child.y });
    return positions;
  }
  for (const [id, box] of stackChildBoxes(parent, parent.w, parent.h)) positions.set(id, { x: box.x, y: box.y });
  return positions;
}
