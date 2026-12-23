// Absolute layout of the document tree: resolves nested coordinates and
// stack layouts into one flat map of world-space rectangles.

import type { DesignDoc, DesignNode } from "./model.ts";

export interface LayoutEntry {
  node: DesignNode;
  parentId: string | null;
  depth: number;
  /** Absolute position and size in world coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Camera of the canvas: zoom and pan in screen pixels. */
export interface View {
  zoom: number;
  panX: number;
  panY: number;
}

/** Local position of each child inside a parent, honouring its stack layout. */
export function childPositions(parent: DesignNode): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (!parent.stack) {
    for (const child of parent.children) positions.set(child.id, { x: child.x, y: child.y });
    return positions;
  }
  const { dir, gap, pad } = parent.stack;
  let cursor = pad;
  for (const child of parent.children) {
    if (!child.visible) {
      positions.set(child.id, { x: pad, y: cursor });
      continue;
    }
    if (dir === "column") {
      positions.set(child.id, { x: pad, y: cursor });
      cursor += child.h + gap;
    } else {
      positions.set(child.id, { x: cursor, y: pad });
      cursor += child.w + gap;
    }
  }
  return positions;
}

export function computeLayout(doc: DesignDoc): Map<string, LayoutEntry> {
  const entries = new Map<string, LayoutEntry>();

  const visit = (node: DesignNode, x: number, y: number, parentId: string | null, depth: number): void => {
    const entry: LayoutEntry = { node, parentId, depth, x, y, w: node.w, h: node.h };
    entries.set(node.id, entry);
    if (node.children.length === 0) return;
    const positions = childPositions(node);
    for (const child of node.children) {
      const local = positions.get(child.id) ?? { x: child.x, y: child.y };
      visit(child, entry.x + local.x, entry.y + local.y, node.id, depth + 1);
    }
  };

  for (const node of doc.root) visit(node, node.x, node.y, null, 0);
  return entries;
}

/** Bounding box of several layout entries. */
export function boundsOf(entries: LayoutEntry[]): { x: number; y: number; w: number; h: number } | null {
  if (entries.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const entry of entries) {
    minX = Math.min(minX, entry.x);
    minY = Math.min(minY, entry.y);
    maxX = Math.max(maxX, entry.x + entry.w);
    maxY = Math.max(maxY, entry.y + entry.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Rectangle of the deepest, topmost node under the world point. Frames clip their children. */
export function hitTest(layout: Map<string, LayoutEntry>, doc: DesignDoc, x: number, y: number): LayoutEntry | null {
  interface Clip {
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const intersects = (clip: Clip | null) => !clip || (x >= clip.x && x <= clip.x + clip.w && y >= clip.y && y <= clip.y + clip.h);
  const visit = (nodes: DesignNode[], clip: Clip | null): LayoutEntry | null => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (!node.visible) continue;
      const entry = layout.get(node.id);
      if (!entry) continue;
      const inside = x >= entry.x && x <= entry.x + entry.w && y >= entry.y && y <= entry.y + entry.h;
      if (!inside || !intersects(clip)) continue;
      // Frames clip their content, so children are only hittable inside them.
      const childClip = node.type === "frame" ? { x: entry.x, y: entry.y, w: entry.w, h: entry.h } : clip;
      const deeper = visit(node.children, childClip);
      return deeper ?? entry;
    }
    return null;
  };
  return visit(doc.root, null);
}

/** Fit the whole document into the viewport with padding. */
export function fitView(doc: DesignDoc, layout: Map<string, LayoutEntry>, viewportW: number, viewportH: number): View {
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  let first = true;
  for (const entry of layout.values()) {
    if (first) {
      minX = entry.x;
      minY = entry.y;
      maxX = entry.x + entry.w;
      maxY = entry.y + entry.h;
      first = false;
    } else {
      minX = Math.min(minX, entry.x);
      minY = Math.min(minY, entry.y);
      maxX = Math.max(maxX, entry.x + entry.w);
      maxY = Math.max(maxY, entry.y + entry.h);
    }
  }
  if (first || doc.root.length === 0) return { zoom: 1, panX: 48, panY: 48 };
  const pad = 80;
  const zoom = Math.min((viewportW - pad * 2) / (maxX - minX), (viewportH - pad * 2) / (maxY - minY), 1.5);
  const clamped = Math.max(0.05, zoom);
  return {
    zoom: clamped,
    panX: (viewportW - (maxX - minX) * clamped) / 2 - minX * clamped,
    panY: (viewportH - (maxY - minY) * clamped) / 2 - minY * clamped,
  };
}
