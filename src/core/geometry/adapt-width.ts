// The first pass of adapting a screen: a new width from the top down, which wraps rows
// and text and lets the content decide the new height.

import { sum } from "../../shared/numbers.ts";
import type { DesignNode } from "../design/model.ts";
import { DEFAULT_LINE_HEIGHT, type CountLines } from "../design/text-metrics.ts";
import { hidesAny, type HiddenOn, withoutHidden } from "./hidden-layers.ts";
import { nestCovered } from "./covered-layers.ts";
import { stackPadding, sizeMode, hugHeight } from "./sizing.ts";
import { wrapLines } from "./row-wrapping.ts";
import { shareWidth } from "./stack-widths.ts";
import { bottom, boundsOf, right } from "./box.ts";
import { canStretch, STRETCH_SHARE, isBox, horizontalRule } from "./resize-rules.ts";
import { type Block, columnRows, flow } from "./placed-blocks.ts";
import { adaptHeight } from "./adapt-height.ts";

/** What stays the same while a whole screen is adapted. */
export interface Context extends HiddenOn {
  lines: CountLines;
}

const MIN_COLUMN = 160;
const KEPT_MARGIN = 24;
const EDGE_MARGIN = 16;

export function adaptWidth(node: DesignNode, w: number, context: Context): DesignNode {
  if (w === node.w && !hidesAny(node, context)) return node;
  if (node.type === "text") return adaptText(node, w, context);
  if (node.children.length === 0) return { ...node, w };
  if (node.stack) return adaptStack(withoutHidden(node, context.device), w, context);
  return adaptPlaced(withoutHidden({ ...node, children: nestCovered(node.children) }, context.device), w, context);
}

function adaptText(node: DesignNode, w: number, { lines }: Context): DesignNode {
  const before = lines(node, node.w);
  const after = lines(node, w);
  if (after <= before) return { ...node, w };
  const line = node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT);
  const fitted = before * line <= node.h + 1;
  return { ...node, w, h: fitted ? Math.max(node.h, Math.ceil(after * line)) : node.h + Math.ceil((after - before) * line) };
}

function stackContentHeight(parent: DesignNode): number {
  const { dir, gap, wrap } = parent.stack!;
  const pad = stackPadding(parent.stack!);
  const visible = parent.children.filter((child) => child.visible);
  if (visible.length === 0) return pad.top + pad.bottom;
  if (dir === "column") return pad.top + pad.bottom + sum(visible.map((child) => child.h)) + gap * (visible.length - 1);
  const lines = wrap ? wrapLines(visible, parent.w - pad.left - pad.right, gap) : [visible];
  return pad.top + pad.bottom + sum(lines.map((line) => Math.max(...line.map((child) => child.h)))) + gap * (lines.length - 1);
}

function adaptStack(parent: DesignNode, w: number, context: Context): DesignNode {
  const { wrap: wasWrap } = parent.stack!;
  const pad = stackPadding(parent.stack!);
  const { widths, wrap } = shareWidth(parent, w);
  const wrapsNow = wrap && !wasWrap;
  const adapted: DesignNode = {
    ...parent,
    w,
    stack: wrap ? { ...parent.stack!, wrap } : parent.stack,
    children: parent.children.map((child) => {
      const target = widths.get(child) ?? child.w;
      const copy = adaptWidth(child, target, context);
      if (wrapsNow && isBox(child) && !child.resize?.y && Math.abs(child.h - (parent.h - pad.top - pad.bottom)) <= 1) return shrinkToContent(copy);
      if (sizeMode(child, "y") === "hug") return { ...copy, h: hugHeight(copy, copy.w) };
      return copy;
    }),
  };
  const before = stackContentHeight(parent);
  const after = stackContentHeight(adapted);
  adapted.h = before <= parent.h + 0.5 ? Math.max(parent.h, after) : parent.h + Math.max(0, after - before);
  return adapted;
}

function adaptPlaced(parent: DesignNode, w: number, context: Context): DesignNode {
  const blocks: Block[] = [];
  const inColumns = new Set<DesignNode>();
  for (const row of columnRows(parent)) {
    for (const child of row) inColumns.add(child);
    blocks.push({ from: boundsOf(row)!, children: adaptColumns(parent, row, w, context) });
  }
  for (const child of parent.children) {
    if (!child.visible || inColumns.has(child)) continue;
    blocks.push({ from: { x: child.x, y: child.y, w: child.w, h: child.h }, children: [adaptSingle(parent, child, w, context)] });
  }

  const adapted = new Map<string, DesignNode>();
  let h = parent.h;
  for (const { from, to, children, dy } of flow(blocks)) {
    for (const child of children) adapted.set(child.id, dy === 0 ? child : { ...child, y: child.y + dy });
    const margin = parent.h - bottom(from);
    if (margin >= -0.5) h = Math.max(h, bottom(to) + Math.min(Math.max(0, margin), KEPT_MARGIN));
  }
  return { ...parent, w, h, children: parent.children.map((child) => adapted.get(child.id) ?? child) };
}

function adaptSingle(parent: DesignNode, child: DesignNode, w: number, context: Context): DesignNode {
  const change = w - parent.w;
  const rule = horizontalRule(parent.w, child);
  let { x, w: width } = child;
  if (rule === "stretch") width = Math.max(1, width + change);
  else if (rule === "center") x += change / 2;
  else if (rule === "right") x += change;

  const before = child.x;
  const after = parent.w - right(child);
  const fitted = before >= -0.5 && after >= -0.5;
  if (fitted && (x < -0.5 || x + width > w + 0.5)) {
    const start = Math.min(before, EDGE_MARGIN);
    const end = w - Math.min(after, EDGE_MARGIN);
    if (canStretch(child)) width = Math.max(1, Math.min(width, end - start));
    x = Math.max(start, Math.min(x, end - width));
  }
  return { ...adaptWidth(child, width, context), x };
}

function shrinkToContent(node: DesignNode): DesignNode {
  const visible = node.children.filter((child) => child.visible);
  if (visible.length === 0) return node;
  const content = node.stack ? stackContentHeight(node) : Math.max(...visible.map(bottom)) + KEPT_MARGIN;
  return { ...node, h: Math.min(node.h, content) };
}

function adaptColumns(parent: DesignNode, row: DesignNode[], w: number, context: Context): DesignNode[] {
  const from = boundsOf(row)!;
  const available = Math.max(1, from.w + w - parent.w);
  const gaps = row.slice(1).map((child, index) => child.x - right(row[index]));
  const widest = Math.max(...row.map((child) => child.w));
  const flexible = row.filter((child) => child.w >= widest / 2);
  const flexibleWidth = sum(flexible.map((child) => child.w));
  const forFlexible = available - sum(gaps) - (sum(row.map((child) => child.w)) - flexibleWidth);
  const widthOf = (child: DesignNode): number => (flexible.includes(child) ? (forFlexible * child.w) / flexibleWidth : child.w);
  const minimum = (child: DesignNode): number => Math.min(child.w, Math.max(MIN_COLUMN, child.w * 0.4));
  const sameHeight = row.every((child) => Math.abs(child.h - row[0].h) <= 1);
  const level = (line: DesignNode[]): DesignNode[] => {
    const height = Math.max(...line.map((child) => child.h));
    return sameHeight ? line.map((child) => adaptHeight(child, height)) : line;
  };

  if (flexible.every((child) => widthOf(child) >= minimum(child))) {
    let x = from.x;
    return level(
      row.map((child, index) => {
        const copy = { ...adaptWidth(child, widthOf(child), context), x };
        x += copy.w + (gaps[index] ?? 0);
        return copy;
      }),
    );
  }

  const gap = Math.max(8, sum(gaps) / gaps.length);
  const lineWidth = (perLine: number): number => (available - gap * (perLine - 1)) / perLine;
  let perLine = flexible.length === row.length ? row.length - 1 : 1;
  while (perLine > 1 && !row.every((child) => lineWidth(perLine) >= minimum(child))) perLine -= 1;

  const result: DesignNode[] = [];
  let y = from.y;
  for (let start = 0; start < row.length; start += perLine) {
    const line = level(
      row.slice(start, start + perLine).map((child, index) => {
        const copy = adaptWidth(child, lineWidth(perLine), context);
        const fillsHeight = child.h >= parent.h * STRETCH_SHARE;
        return { ...(fillsHeight ? shrinkToContent(copy) : copy), x: from.x + index * (lineWidth(perLine) + gap), y };
      }),
    );
    result.push(...line);
    y += Math.max(...line.map((child) => child.h)) + gap;
  }
  return result;
}
