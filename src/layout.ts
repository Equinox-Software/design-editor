// Absolute layout of the document tree: resolves nested coordinates and
// stack layouts into one flat map of world-space rectangles.

import type { DesignDoc, DesignNode } from "./model.ts";

export interface LayoutEntry {
  node: DesignNode;
  parentId: string | null;
  /** Root layer the entry belongs to (useful for incremental layout). */
  rootId?: string;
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

/** Splits the children of a wrapping row into the lines they take. */
export function wrapLines(children: DesignNode[], innerWidth: number, gap: number): DesignNode[][] {
  const lines: DesignNode[][] = [];
  let used = 0;
  for (const child of children) {
    const line = lines[lines.length - 1];
    if (line && used + gap + child.w <= innerWidth + 0.5) {
      line.push(child);
      used += gap + child.w;
    } else {
      lines.push([child]);
      used = child.w;
    }
  }
  return lines;
}

/** Local position of each child inside a parent, honouring its stack layout. */
export function childPositions(parent: DesignNode): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (!parent.stack) {
    for (const child of parent.children) positions.set(child.id, { x: child.x, y: child.y });
    return positions;
  }
  const { dir, gap, pad } = parent.stack;
  if (parent.stack.wrap && dir === "row") {
    let y = pad;
    for (const child of parent.children) positions.set(child.id, { x: pad, y: pad });
    for (const line of wrapLines(parent.children.filter((child) => child.visible), parent.w - pad * 2, gap)) {
      let x = pad;
      for (const child of line) {
        positions.set(child.id, { x, y });
        x += child.w + gap;
      }
      y += Math.max(...line.map((child) => child.h)) + gap;
    }
    return positions;
  }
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

function visitRoot(root: DesignNode, entries: Map<string, LayoutEntry>): string[] {
  const rootId = root.id;
  const ids: string[] = [];
  const visit = (node: DesignNode, x: number, y: number, parentId: string | null, depth: number): void => {
    const entry: LayoutEntry = { node, parentId, rootId, depth, x, y, w: node.w, h: node.h };
    entries.set(node.id, entry);
    ids.push(node.id);
    if (node.children.length === 0) return;
    const positions = childPositions(node);
    for (const child of node.children) {
      const local = positions.get(child.id) ?? { x: child.x, y: child.y };
      visit(child, entry.x + local.x, entry.y + local.y, node.id, depth + 1);
    }
  };
  visit(root, root.x, root.y, null, 0);
  return ids;
}

/** Entry ids per root for layout maps produced here, so incremental updates need not scan every entry. */
const LAYOUT_GROUPS = new WeakMap<Map<string, LayoutEntry>, Map<string, string[]>>();

export function computeLayout(doc: DesignDoc): Map<string, LayoutEntry> {
  const entries = new Map<string, LayoutEntry>();
  const groups = new Map<string, string[]>();
  for (const node of doc.root) groups.set(node.id, visitRoot(node, entries));
  LAYOUT_GROUPS.set(entries, groups);
  return entries;
}

/**
 * Incremental layout: roots that did not change reuse their previous entries
 * (same objects, no traversal of their subtrees), while changed/new roots are
 * resolved again. Falls back to a full layout when a changed id cannot be
 * matched to a current root.
 */
export function updateLayout(doc: DesignDoc, previous: Map<string, LayoutEntry>, changedRoots: ReadonlySet<string>): Map<string, LayoutEntry> {
  const currentRoots = new Map(doc.root.map((root) => [root.id, root]));
  const changed = new Set<string>();
  for (const id of changedRoots) {
    if (currentRoots.has(id)) {
      changed.add(id);
      continue;
    }
    const old = previous.get(id);
    if (!old) return computeLayout(doc);
    let rootId = old.rootId;
    if (!rootId) {
      let entry: LayoutEntry | undefined = old;
      while (entry?.parentId) entry = previous.get(entry.parentId);
      rootId = entry?.node.id;
    }
    if (!rootId || !currentRoots.has(rootId)) return computeLayout(doc);
    changed.add(rootId);
  }
  if (changed.size === 0) return new Map(doc.root.flatMap((root) => {
    const list: Array<[string, LayoutEntry]> = [];
    const walk = (node: DesignNode): void => {
      const entry = previous.get(node.id);
      if (entry) list.push([node.id, entry]);
      for (const child of node.children) walk(child);
    };
    walk(root);
    return list;
  }));
  const previousGroups = LAYOUT_GROUPS.get(previous);
  if (previousGroups) {
    const entries = new Map(previous);
    const keep = new Set(doc.root.map((root) => root.id).filter((id) => !changed.has(id)));
    for (const [rootId, ids] of previousGroups) {
      if (keep.has(rootId)) continue;
      for (const id of ids) entries.delete(id);
    }
    const groups = new Map<string, string[]>();
    for (const rootId of keep) {
      const ids = previousGroups.get(rootId);
      if (ids) groups.set(rootId, ids);
    }
    for (const root of doc.root) {
      if (keep.has(root.id)) continue;
      groups.set(root.id, visitRoot(root, entries));
    }
    LAYOUT_GROUPS.set(entries, groups);
    return entries;
  }
  const grouped = new Map<string, Array<[string, LayoutEntry]>>();
  for (const [id, entry] of previous) {
    const rootId = entry.rootId ?? (() => {
      let current: LayoutEntry | undefined = entry;
      while (current?.parentId) current = previous.get(current.parentId);
      return current?.node.id;
    })();
    if (!rootId) continue;
    const list = grouped.get(rootId);
    if (list) list.push([id, entry]);
    else grouped.set(rootId, [[id, entry]]);
  }
  const entries = new Map<string, LayoutEntry>();
  const groups = new Map<string, string[]>();
  for (const root of doc.root) {
    if (!changed.has(root.id) && grouped.has(root.id)) {
      const ids: string[] = [];
      for (const [id, entry] of grouped.get(root.id)!) {
        entries.set(id, entry);
        ids.push(id);
      }
      groups.set(root.id, ids);
    } else {
      groups.set(root.id, visitRoot(root, entries));
    }
  }
  LAYOUT_GROUPS.set(entries, groups);
  return entries;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bounding box of several layout entries. */
export function boundsOf(entries: LayoutEntry[]): Bounds | null {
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

/** The camera that centers a box in a viewport, as large as the margin and the zoom limit allow. */
export function fitBounds(box: Bounds, viewportW: number, viewportH: number, margin: number, maxZoom: number): View {
  const zoom = Math.max(0.05, Math.min((viewportW - margin * 2) / box.w, (viewportH - margin * 2) / box.h, maxZoom));
  return {
    zoom,
    panX: (viewportW - box.w * zoom) / 2 - box.x * zoom,
    panY: (viewportH - box.h * zoom) / 2 - box.y * zoom,
  };
}

/** Fit the whole document into the viewport with padding. */
export function fitView(doc: DesignDoc, layout: Map<string, LayoutEntry>, viewportW: number, viewportH: number): View {
  const box = doc.root.length > 0 ? boundsOf([...layout.values()]) : null;
  return box ? fitBounds(box, viewportW, viewportH, 80, 1.5) : { zoom: 1, panX: 48, panY: 48 };
}
