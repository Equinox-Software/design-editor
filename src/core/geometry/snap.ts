// Snapping: while layers move, their center and edges catch those of the parent
// frame and of the layers beside them. Pure geometry, no DOM.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import type { LayoutEntry } from "./layout.ts";
import { findNode, findParent, siblingsOf } from "../design/tree.ts";
import { type Bounds, boundsOf } from "./box.ts";

/** An alignment line to draw, in world coordinates: x = at (axis x) or y = at. */
export interface Guide {
  axis: "x" | "y";
  at: number;
  from: number;
  to: number;
}

export interface Snap {
  dx: number;
  dy: number;
  guides: Guide[];
}

export interface SnapKinds {
  centers: boolean;
  edges: boolean;
}

/** Lines of a box that can align with those of another, centers first so they win a tie. */
function linePairs(moving: { start: number; size: number }, target: { start: number; size: number }, { centers, edges }: SnapKinds): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  if (centers) pairs.push([moving.start + moving.size / 2, target.start + target.size / 2]);
  if (edges) {
    for (const from of [moving.start, moving.start + moving.size]) {
      for (const to of [target.start, target.start + target.size]) pairs.push([from, to]);
    }
  }
  return pairs;
}

function snapAxis(moving: Bounds, targets: Bounds[], threshold: number, kinds: SnapKinds, axis: "x" | "y"): { delta: number; guide: Guide } | null {
  const [start, size, crossStart, crossSize] = axis === "x" ? (["x", "w", "y", "h"] as const) : (["y", "h", "x", "w"] as const);
  let best: { delta: number; at: number; target: Bounds } | null = null;
  for (const target of targets) {
    for (const [from, to] of linePairs({ start: moving[start], size: moving[size] }, { start: target[start], size: target[size] }, kinds)) {
      const delta = to - from;
      if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, at: to, target };
    }
  }
  if (!best) return null;
  const { delta, at, target } = best;
  return {
    delta,
    guide: {
      axis,
      at,
      from: Math.min(moving[crossStart], target[crossStart]),
      to: Math.max(moving[crossStart] + moving[crossSize], target[crossStart] + target[crossSize]),
    },
  };
}

/** The shift that aligns `moving` with the nearest target within the threshold, per axis. */
export function snapBox(moving: Bounds, targets: Bounds[], threshold: number, kinds: SnapKinds): Snap {
  const x = snapAxis(moving, targets, threshold, kinds, "x");
  const y = snapAxis(moving, targets, threshold, kinds, "y");
  return { dx: x?.delta ?? 0, dy: y?.delta ?? 0, guides: [x, y].flatMap((hit) => (hit ? [hit.guide] : [])) };
}

export interface ResizeOptions {
  dx: number;
  dy: number;
  /** Corner handles keep the proportions of the start. */
  keepRatio: boolean;
  targets: Bounds[];
  /** Zero turns snapping off. */
  threshold: number;
  kinds: SnapKinds;
}

const MIN_SIZE = 4;

/** Where along the axis a dragged edge catches a line of a target. */
function snapEdge(
  edge: number,
  fixed: number,
  box: Bounds,
  axis: "x" | "y",
  { targets, threshold, kinds }: ResizeOptions,
): { at: number; guide: Guide } | null {
  if (threshold <= 0) return null;
  const [start, size, crossStart, crossSize] = axis === "x" ? (["x", "w", "y", "h"] as const) : (["y", "h", "x", "w"] as const);
  const isAllowed = (at: number): boolean => Math.abs(at - fixed) >= MIN_SIZE && at > fixed === edge > fixed;
  let best: { at: number; line: number; distance: number; target: Bounds } | null = null;
  const offer = (at: number, line: number, target: Bounds): void => {
    const distance = Math.abs(at - edge);
    if (distance <= threshold && isAllowed(at) && (!best || distance < best.distance)) best = { at, line, distance, target };
  };
  for (const target of targets) {
    const middle = target[start] + target[size] / 2;
    if (kinds.edges) {
      offer(target[start], target[start], target);
      offer(target[start] + target[size], target[start] + target[size], target);
    }
    if (kinds.centers) {
      offer(middle, middle, target);
      // The edge that puts the layer's own center on the target's.
      offer(2 * middle - fixed, middle, target);
    }
  }
  const hit = best as { at: number; line: number; target: Bounds } | null;
  if (!hit) return null;
  const { at, line, target } = hit;
  return {
    at,
    guide: {
      axis,
      at: line,
      from: Math.min(box[crossStart], target[crossStart]),
      to: Math.max(box[crossStart] + box[crossSize], target[crossStart] + target[crossSize]),
    },
  };
}

/**
 * The box a handle drag leads to. The side opposite the handle never moves,
 * and dragged edges catch the lines of the targets. Boxes share one
 * coordinate system.
 */
export function resizeBox(start: Bounds, handle: string, options: ResizeOptions): { box: Bounds; guides: Guide[] } {
  const { dx, dy, keepRatio } = options;
  const isWest = handle.includes("w");
  const isNorth = handle.includes("n");
  const isHorizontal = isWest || handle.includes("e");
  const isVertical = isNorth || handle.includes("s");
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  const isRatio = keepRatio && isHorizontal && isVertical && start.w > 0 && start.h > 0;

  let w = isHorizontal ? Math.max(MIN_SIZE, start.w + (isWest ? -dx : dx)) : start.w;
  let h = isVertical ? Math.max(MIN_SIZE, start.h + (isNorth ? -dy : dy)) : start.h;
  // The axis pulled further drives a proportional resize; only that one snaps.
  const isWide = Math.abs(w / start.w - 1) >= Math.abs(h / start.h - 1);
  if (isRatio) {
    const scale = Math.max(isWide ? w / start.w : h / start.h, MIN_SIZE / Math.min(start.w, start.h));
    w = start.w * scale;
    h = start.h * scale;
  }
  const place = (): Bounds => ({ x: isWest ? right - w : start.x, y: isNorth ? bottom - h : start.y, w, h });

  const guides: Guide[] = [];
  if (isHorizontal && !(isRatio && !isWide)) {
    const fixed = isWest ? right : start.x;
    const hit = snapEdge(isWest ? right - w : start.x + w, fixed, place(), "x", options);
    if (hit) {
      w = Math.abs(hit.at - fixed);
      if (isRatio) h = (w * start.h) / start.w;
      guides.push(hit.guide);
    }
  }
  if (isVertical && !(isRatio && isWide)) {
    const fixed = isNorth ? bottom : start.y;
    const hit = snapEdge(isNorth ? bottom - h : start.y + h, fixed, place(), "y", options);
    if (hit) {
      h = Math.abs(hit.at - fixed);
      if (isRatio) w = (h * start.w) / start.h;
      guides.push(hit.guide);
    }
  }
  return { box: place(), guides };
}

/** What moving layers can align with: their shared parent frame first, then its other children. */
export function snapTargets(doc: DesignDoc, layout: Map<string, LayoutEntry>, ids: string[]): Bounds[] {
  const parents = new Set(ids.map((id) => findParent(doc.root, id)));
  if (ids.length === 0 || parents.size !== 1) return [];
  const [parent] = parents;
  if (parent?.stack) return [];
  const siblings = siblingsOf(doc, ids[0]).filter((node) => node.visible && !ids.includes(node.id));
  const guides = (doc.guides ?? []).map((guide): Bounds =>
    guide.axis === "x" ? { x: guide.at, y: -1_000_000, w: 0, h: 2_000_000 } : { x: -1_000_000, y: guide.at, w: 2_000_000, h: 0 },
  );
  const boxes: Bounds[] = [...(parent ? [parent] : []), ...siblings].flatMap((node) => layout.get(node.id) ?? []);
  return [...boxes, ...guides];
}

/** Bounding box of layers in world coordinates. */
export function boxOf(layout: Map<string, LayoutEntry>, ids: string[]): Bounds | null {
  return boundsOf(ids.flatMap((id) => layout.get(id) ?? []));
}

/** The frame a layer can be centered in: its parent, unless a stack places it. */
export function centeringParent(doc: DesignDoc, id: string): DesignNode | null {
  const parent = findParent(doc.root, id);
  return parent && !parent.stack ? parent : null;
}

export function centerInParent(doc: DesignDoc, id: string, axis: "x" | "y"): void {
  const node = findNode(doc.root, id);
  const parent = centeringParent(doc, id);
  if (!node || !parent) return;
  if (axis === "x") node.x = Math.round((parent.w - node.w) / 2);
  else node.y = Math.round((parent.h - node.h) / 2);
}
