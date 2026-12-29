// Viewports for previewing a screen at another size. Layers follow their
// `resize` rules; where a layer has none, its reaction is inferred from where
// it sits in its parent. Pure data, no DOM.
//
// A screen is adapted in two passes: widths first, from the top down, which
// wraps rows and text and lets the content decide the new height, then the
// height that is left over in the viewport.

import { textOfNode, type Device, type DesignNode, type ResizeRule } from "./model.ts";
import { hugHeight, hugWidth, sizeMode, stackChildBoxes, stackPadding, wrapLines } from "./layout.ts";
import { wrapTextSpaced } from "./text-metrics.ts";

export type ViewportId = "design" | "phone" | "tablet" | "desktop" | "custom" | "all";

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

export const VIEWPORTS: readonly ViewportPreset[] = [
  { id: "design", label: "Design", size: null },
  { id: "phone", label: "Phone", size: { w: 390, h: 844 } },
  { id: "tablet", label: "Tablet", size: { w: 820, h: 1180 } },
  { id: "desktop", label: "Desktop", size: { w: 1440, h: 900 } },
];

/** The sizes "all" shows next to each other. */
export const DEVICE_VIEWPORTS = VIEWPORTS.filter((viewport) => viewport.size !== null);

export const CUSTOM_WIDTH = { min: 280, max: 1920 } as const;

/** A viewport of any width, as tall as the usual device of that width. */
export function customViewport(width: number): ViewportPreset {
  const w = Math.round(Math.min(CUSTOM_WIDTH.max, Math.max(CUSTOM_WIDTH.min, width)));
  const like = VIEWPORTS.find((viewport) => viewport.id === deviceOf(w))!;
  return { id: "custom", label: "Custom", size: { w, h: like.size!.h } };
}

export function deviceOf(width: number): Device {
  if (width < 600) return "phone";
  return width < 1024 ? "tablet" : "desktop";
}

/** Number of lines a text takes at a width. */
export type CountLines = (node: DesignNode, width: number) => number;

const estimateLines: CountLines = (node, width) => wrapTextSpaced(textOfNode(node), width, node.fontSize, node.fontWeight, node.letterSpacing ?? 0).length;

interface Context {
  /** Null when a layer only gets another size, whatever the screen. */
  device: Device | null;
  lines: CountLines;
  /** Per-call memo for whether a subtree hides something on this device. */
  hidden: WeakMap<DesignNode, boolean>;
}

const LINE_HEIGHT = 1.3;
/** Share of the parent's size from which a layer counts as filling it. */
const STRETCH_SHARE = 0.6;
/** Share of a row's width its children must fill before they flex. */
const FILLED_ROW_SHARE = 0.9;
/** Boxes side by side that take at least this share of the parent are columns. */
const COLUMNS_SHARE = 0.5;
const MIN_COLUMN = 160;
const MIN_ROW_BOX = 120;
const MIN_ROW_TEXT = 48;
const CENTER_TOLERANCE = 2;
/** Free space kept around layers that move because the space got tight. */
const KEPT_GAP = 48;
const KEPT_MARGIN = 24;
const EDGE_MARGIN = 16;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const right = (box: Box): number => box.x + box.w;
const bottom = (box: Box): number => box.y + box.h;
const overlapX = (a: Box, b: Box): number => Math.min(right(a), right(b)) - Math.max(a.x, b.x);
const overlapY = (a: Box, b: Box): number => Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
const overlaps = (a: Box, b: Box): boolean => overlapX(a, b) > 0.5 && overlapY(a, b) > 0.5;
const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && right(inner) <= right(outer) + 0.5 && bottom(inner) <= bottom(outer) + 0.5;
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

function boundsOf(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return { x, y, w: Math.max(...boxes.map(right)) - x, h: Math.max(...boxes.map(bottom)) - y };
}

function isBox(node: DesignNode): boolean {
  return node.type === "frame" || node.type === "rect" || node.type === "image";
}

function canStretch(node: DesignNode): boolean {
  return isBox(node) || node.type === "text";
}

// ------------------------------------------------------------ rules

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

// ------------------------------------------------------------ preparation

/**
 * Labels are often drawn over a card instead of inside it. For adapting, a
 * layer that lies completely on a box below it becomes that box's child, so
 * both move and grow together.
 */
function nestCovered(children: DesignNode[]): DesignNode[] {
  const owner = new Map<DesignNode, DesignNode>();
  const belongsTo = (node: DesignNode, box: DesignNode): boolean => {
    for (let at = owner.get(node); at; at = owner.get(at)) if (at === box) return true;
    return false;
  };
  children.forEach((child, index) => {
    if (!child.visible || child.resize) return;
    for (let below = index - 1; below >= 0; below -= 1) {
      const box = children[below];
      if (!box.visible || !overlaps(box, child)) continue;
      if (isBox(box) && !box.stack && contains(box, child)) {
        const between = children.slice(below + 1, index).filter((node) => node.visible && overlaps(node, child));
        if (between.every((node) => belongsTo(node, box))) owner.set(child, box);
        return;
      }
    }
  });
  if (owner.size === 0) return children;
  const withOwned = (node: DesignNode): DesignNode => {
    const owned = children.filter((child) => owner.get(child) === node);
    if (owned.length === 0) return node;
    return { ...node, children: [...node.children, ...owned.map((child) => ({ ...withOwned(child), x: child.x - node.x, y: child.y - node.y }))] };
  };
  return children.filter((child) => !owner.has(child)).map(withOwned);
}

function isHidden(node: DesignNode, device: Device | null): boolean {
  return device !== null && (node.hideOn?.includes(device) ?? false);
}

function hidesAny(node: DesignNode, context: Context): boolean {
  if (context.device === null) return false;
  const cached = context.hidden.get(node);
  if (cached !== undefined) return cached;
  let hidden = isHidden(node, context.device);
  if (!hidden) {
    for (const child of node.children) {
      if (hidesAny(child, context)) {
        hidden = true;
        break;
      }
    }
  }
  context.hidden.set(node, hidden);
  return hidden;
}

/** Leaves out the layers hidden on the device; a full-height or full-width one gives its space back. */
function withoutHidden(parent: DesignNode, device: Device | null): DesignNode {
  const hidden = parent.children.filter((child) => child.visible && isHidden(child, device));
  if (hidden.length === 0) return parent;
  let { w, h } = parent;
  let children = parent.children.map((child) => (hidden.includes(child) ? { ...child, visible: false } : child));
  if (!parent.stack) {
    for (const gone of hidden) {
      const fullHeight = gone.h >= parent.h * FILLED_ROW_SHARE;
      if (fullHeight && gone.w < w && (gone.x <= 1 || right(gone) >= parent.w - 1)) {
        w -= gone.w;
        children = children.map((child) => (child.visible && child.x >= right(gone) - 1 ? { ...child, x: child.x - gone.w } : child));
      } else if (gone.w >= parent.w * FILLED_ROW_SHARE && gone.h < h) {
        h -= gone.h;
        children = children.map((child) => (child.visible && child.y >= bottom(gone) - 1 ? { ...child, y: child.y - gone.h } : child));
      }
    }
  }
  return { ...parent, w, h, children };
}

// ------------------------------------------------------------ widths

function adaptWidth(node: DesignNode, w: number, context: Context): DesignNode {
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
  const line = node.fontSize * (node.lineHeight ?? LINE_HEIGHT);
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
  const { dir, gap, wrap: wasWrap } = parent.stack!;
  const pad = stackPadding(parent.stack!);
  const inner = parent.w - pad.left - pad.right;
  const newInner = Math.max(1, w - pad.left - pad.right);
  const widths = new Map(parent.children.map((child) => [child, child.w]));
  const cap = (child: DesignNode): number => (canStretch(child) && child.w <= inner ? Math.min(child.w, newInner) : child.w);
  let wrap = wasWrap ?? false;
  const explicit = parent.children.some((child) => child.sizing?.x || child.sizing?.y);

  if (dir === "column") {
    for (const child of parent.children) {
      const mode = sizeMode(child, "x");
      if (mode === "fill") widths.set(child, newInner);
      else if (mode === "hug") widths.set(child, Math.min(newInner, Math.max(1, hugWidth(child))));
      else if (parent.stack!.align === "stretch" && child.sizing?.x !== "hug") widths.set(child, newInner);
      else if (child.sizing?.x === "fixed" && explicit) widths.set(child, child.w);
      else {
        const stretches = child.resize?.x ? child.resize.x === "stretch" : canStretch(child) && child.w >= inner * STRETCH_SHARE;
        widths.set(child, stretches ? Math.max(1, child.w + w - parent.w) : cap(child));
      }
    }
  } else if (wrap) {
    for (const child of parent.children) {
      const mode = sizeMode(child, "x");
      if (mode === "hug") widths.set(child, Math.min(newInner, Math.max(1, hugWidth(child))));
      else if (child.sizing?.x === "fixed") widths.set(child, child.w);
      else widths.set(child, cap(child));
    }
  } else if (explicit) {
    const visible = parent.children.filter((child) => child.visible);
    const flexible = visible.filter((child) => sizeMode(child, "x") === "fill");
    const fixed = visible.filter((child) => sizeMode(child, "x") !== "fill");
    const fixedWidth = sum(fixed.map((child) => (sizeMode(child, "x") === "hug" ? Math.min(newInner, Math.max(1, hugWidth(child))) : child.w)));
    for (const child of visible) {
      if (sizeMode(child, "x") === "fill")
        widths.set(child, Math.max(1, (newInner - gap * Math.max(0, visible.length - 1) - fixedWidth) / Math.max(1, flexible.length)));
      else if (sizeMode(child, "x") === "hug") widths.set(child, Math.min(newInner, Math.max(1, hugWidth(child))));
      else widths.set(child, child.w);
    }
  } else {
    const visible = parent.children.filter((child) => child.visible);
    const used = sum(visible.map((child) => child.w)) + gap * Math.max(0, visible.length - 1);
    const chosen = visible.filter((child) => child.resize?.x === "stretch");
    const flexible = chosen.length > 0 ? chosen : visible.filter((child) => canStretch(child) && !child.resize?.x);
    const flexibleWidth = sum(flexible.map((child) => child.w));
    const filled = chosen.length > 0 || used >= inner * FILLED_ROW_SHARE;
    const change = filled ? w - parent.w : Math.min(0, newInner - used);
    const share = (child: DesignNode): number => child.w + (change * child.w) / flexibleWidth;
    const minimum = (child: DesignNode): number => Math.min(child.w, isBox(child) ? MIN_ROW_BOX : MIN_ROW_TEXT);
    if (flexible.every((child) => share(child) >= minimum(child)) && (flexible.length > 0 || change === 0)) {
      for (const child of flexible) widths.set(child, share(child));
    } else {
      wrap = true;
      for (const child of visible) widths.set(child, cap(child));
      if (filled) {
        const sized = visible.map((child) => ({ ...child, w: widths.get(child)! }));
        for (const line of wrapLines(sized, newInner, gap)) {
          const growing = line.filter(isBox);
          const free = newInner - sum(line.map((child) => child.w)) - gap * (line.length - 1);
          for (const copy of growing) widths.set(visible[sized.indexOf(copy)], copy.w + (free * copy.w) / sum(growing.map((child) => child.w)));
        }
      }
    }
  }

  const wrapsNow = wrap && !wasWrap;
  const adapted: DesignNode = {
    ...parent,
    w,
    stack: wrap ? { ...parent.stack!, wrap } : parent.stack,
    children: parent.children.map((child) => {
      const target = widths.get(child)!;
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

/** Layers that move as one: a single layer or a row of columns. */
interface Block {
  from: Box;
  children: DesignNode[];
}

function adaptPlaced(parent: DesignNode, w: number, context: Context): DesignNode {
  const blocks: Block[] = [];
  const inColumns = new Set<DesignNode>();
  for (const row of columnRows(parent)) {
    for (const child of row) inColumns.add(child);
    blocks.push({ from: boundsOf(row), children: adaptColumns(parent, row, w, context) });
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

/** Boxes drawn side by side that together fill much of the parent. */
function columnRows(parent: DesignNode): DesignNode[][] {
  const free = parent.children.filter(
    (child) => child.visible && isBox(child) && !child.resize?.x && child.w >= 80 && child.x >= 0 && right(child) <= parent.w + 0.5,
  );
  const rows: DesignNode[][] = [];
  const taken = new Set<DesignNode>();
  for (const seed of free) {
    if (taken.has(seed)) continue;
    const row = free.filter((child) => !taken.has(child) && overlapY(seed, child) >= Math.min(seed.h, child.h) / 2).sort((a, b) => a.x - b.x);
    const separate = row.every((child, index) => index === 0 || child.x >= right(row[index - 1]) - 1);
    if (row.length < 2 || !separate || sum(row.map((child) => child.w)) < parent.w * COLUMNS_SHARE) continue;
    for (const child of row) taken.add(child);
    rows.push(row);
  }
  return rows;
}

function shrinkToContent(node: DesignNode): DesignNode {
  const visible = node.children.filter((child) => child.visible);
  if (visible.length === 0) return node;
  const content = node.stack ? stackContentHeight(node) : Math.max(...visible.map(bottom)) + KEPT_MARGIN;
  return { ...node, h: Math.min(node.h, content) };
}

function adaptColumns(parent: DesignNode, row: DesignNode[], w: number, context: Context): DesignNode[] {
  const from = boundsOf(row);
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

/** Moves blocks down where the ones above them grew or where they would now collide. */
function flow(blocks: Block[]): Array<Block & { to: Box; dy: number }> {
  const placed: Array<Block & { to: Box; dy: number }> = [];
  for (const block of blocks.toSorted((a, b) => a.from.y - b.from.y || a.from.x - b.from.x)) {
    const { from } = block;
    const to = boundsOf(block.children);
    const start = to.y;
    for (const above of placed) {
      const gap = from.y - bottom(above.from);
      if (gap >= -1 && overlapX(from, above.from) > 0) to.y = Math.max(to.y, bottom(above.to) + Math.min(gap, KEPT_GAP));
    }
    for (let hit: (Block & { to: Box }) | undefined; (hit = placed.find((other) => overlaps(to, other.to) && !overlaps(from, other.from)));) {
      to.y = bottom(hit.to) + 8;
    }
    placed.push({ ...block, to, dy: to.y - start });
  }
  return placed;
}

// ------------------------------------------------------------ heights

function adaptHeight(node: DesignNode, h: number): DesignNode {
  const change = h - node.h;
  if (change === 0) return node;
  if (node.children.length === 0) return { ...node, h };
  return { ...node, h, children: node.stack ? stretchStackHeights(node, change) : node.children.map((child) => moveToHeight(node, child, change)) };
}

function stretchStackHeights(parent: DesignNode, change: number): DesignNode[] {
  const { dir, gap, wrap } = parent.stack!;
  const pad = stackPadding(parent.stack!);
  const inner = parent.h - pad.top - pad.bottom;
  const visible = parent.children.filter((child) => child.visible);
  if (dir === "row") {
    if (wrap) return parent.children;
    return parent.children.map((child) => {
      const mode = sizeMode(child, "y");
      if (mode === "fill" || (parent.stack!.align === "stretch" && mode !== "hug" && child.sizing?.y === undefined)) return adaptHeight(child, inner);
      if (mode === "hug") return { ...child, h: hugHeight(child, child.w) };
      if (child.sizing?.y === "fixed") return child;
      const stretches = child.resize?.y ? child.resize.y === "stretch" : isBox(child) && Math.abs(child.h - inner) <= 1;
      return stretches ? adaptHeight(child, Math.max(1, child.h + change)) : child;
    });
  }
  const fills = visible.filter((child) => sizeMode(child, "y") === "fill");
  if (fills.length > 0) {
    const fixedHeight = sum(visible.filter((child) => sizeMode(child, "y") !== "fill").map((child) => child.h));
    const share = Math.max(1, (inner - gap * Math.max(0, visible.length - 1) - fixedHeight) / fills.length);
    return parent.children.map((child) =>
      fills.includes(child) ? adaptHeight(child, share) : sizeMode(child, "y") === "hug" ? { ...child, h: hugHeight(child, child.w) } : child,
    );
  }
  const chosen = visible.filter((child) => child.resize?.y === "stretch");
  const filled = Math.abs(sum(visible.map((child) => child.h)) + gap * (visible.length - 1) - inner) <= 1;
  const stretching = chosen.length > 0 || !filled ? chosen : visible.filter((child) => isBox(child) && !child.resize?.y && child.h >= inner * STRETCH_SHARE);
  return parent.children.map((child) => (stretching.includes(child) ? adaptHeight(child, Math.max(1, child.h + change / stretching.length)) : child));
}

function moveToHeight(parent: DesignNode, child: DesignNode, change: number): DesignNode {
  switch (verticalRule(parent.h, child)) {
    case "stretch":
      return adaptHeight(child, Math.max(1, child.h + change));
    case "center":
      return { ...child, y: child.y + change / 2 };
    case "bottom":
      return { ...child, y: child.y + change };
    default:
      return child;
  }
}

// ------------------------------------------------------------ entry points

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

/** Ids of visible layers mapped to whether they stay within the width of their parent. */
export function widthFits(root: DesignNode): Map<string, { fits: boolean; name: string }> {
  const result = new Map<string, { fits: boolean; name: string }>();
  const visit = (parent: DesignNode): void => {
    if (!parent.stack) {
      for (const child of parent.children) {
        if (!child.visible) continue;
        result.set(child.id, { fits: child.x >= -0.5 && child.x + child.w <= parent.w + 0.5, name: child.name });
        visit(child);
      }
      return;
    }
    const boxes = stackChildBoxes(parent, parent.w, parent.h);
    for (const child of parent.children) {
      if (!child.visible) continue;
      const { x } = boxes.get(child.id)!;
      result.set(child.id, { fits: x >= -0.5 && x + child.w <= parent.w + 0.5, name: child.name });
      visit(child);
    }
  };
  visit(root);
  return result;
}

/** Names of layers that fit their parent as drawn but stick out of it in the adapted copy. */
export function brokenLayers(
  original: DesignNode,
  adapted: DesignNode,
  before: ReadonlyMap<string, { fits: boolean; name: string }> = widthFits(original),
): string[] {
  const broken: string[] = [];
  const visit = (parent: DesignNode): void => {
    if (!parent.stack) {
      for (const child of parent.children) {
        if (!child.visible) continue;
        if (!(child.x >= -0.5 && child.x + child.w <= parent.w + 0.5) && before.get(child.id)?.fits) broken.push(child.name);
        visit(child);
      }
      return;
    }
    const boxes = stackChildBoxes(parent, parent.w, parent.h);
    for (const child of parent.children) {
      if (!child.visible) continue;
      const { x } = boxes.get(child.id)!;
      if (!(x >= -0.5 && x + child.w <= parent.w + 0.5) && before.get(child.id)?.fits) broken.push(child.name);
      visit(child);
    }
  };
  visit(adapted);
  return broken;
}
