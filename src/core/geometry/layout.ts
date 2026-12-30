// Absolute layout of the document tree: resolves nested coordinates and
// stack layouts into one flat map of world-space rectangles.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { sizeMode, hugWidth, hugHeight, constrainSize, clampWidth, clampHeight } from "./sizing.ts";
import { stackChildBoxes } from "./stack-layout.ts";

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

function visitLayout(
  node: DesignNode,
  x: number,
  y: number,
  parentId: string | null,
  depth: number,
  rootId: string,
  entries: Map<string, LayoutEntry>,
  ids: string[],
  resolvedW?: number,
  resolvedH?: number,
): void {
  let w = resolvedW ?? node.w;
  let h = resolvedH ?? node.h;
  if (resolvedW === undefined) {
    if (sizeMode(node, "x") === "hug") w = hugWidth(node);
    if (sizeMode(node, "y") === "hug") h = hugHeight(node, w);
    const size = constrainSize(node, w, h);
    w = size.w;
    h = size.h;
  }
  const entry: LayoutEntry = { node, parentId, rootId, depth, x, y, w, h };
  entries.set(node.id, entry);
  ids.push(node.id);
  if (node.children.length === 0) return;
  if (node.stack) {
    const boxes = stackChildBoxes(node, w, h);
    for (const child of node.children) {
      const box = boxes.get(child.id) ?? { x: child.x, y: child.y, w: clampWidth(child, child.w), h: clampHeight(child, child.h) };
      visitLayout(child, x + box.x, y + box.y, node.id, depth + 1, rootId, entries, ids, box.w, box.h);
    }
    return;
  }
  for (const child of node.children) {
    const cw = sizeMode(child, "x") === "hug" ? hugWidth(child) : clampWidth(child, child.w);
    const ch = sizeMode(child, "y") === "hug" ? hugHeight(child, cw) : clampHeight(child, child.h);
    visitLayout(child, x + child.x, y + child.y, node.id, depth + 1, rootId, entries, ids, cw, ch);
  }
}

function visitRoot(root: DesignNode, entries: Map<string, LayoutEntry>): string[] {
  const ids: string[] = [];
  visitLayout(root, root.x, root.y, null, 0, root.id, entries, ids);
  return ids;
}

/** Ids of the entries under each root. */
type Groups = Map<string, string[]>;

/** Entry ids per root for layout maps produced here, so incremental updates need not scan every entry. */
const LAYOUT_GROUPS = new WeakMap<Map<string, LayoutEntry>, Groups>();

export function computeLayout(doc: DesignDoc): Map<string, LayoutEntry> {
  const entries = new Map<string, LayoutEntry>();
  const groups: Groups = new Map();
  for (const node of doc.root) groups.set(node.id, visitRoot(node, entries));
  LAYOUT_GROUPS.set(entries, groups);
  return entries;
}

function rootIdOf(entry: LayoutEntry, entries: Map<string, LayoutEntry>): string | undefined {
  if (entry.rootId) return entry.rootId;
  let current: LayoutEntry | undefined = entry;
  while (current?.parentId) current = entries.get(current.parentId);
  return current?.node.id;
}

function groupByRoot(entries: Map<string, LayoutEntry>): Groups {
  const groups: Groups = new Map();
  for (const [id, entry] of entries) {
    const rootId = rootIdOf(entry, entries) ?? "";
    const ids = groups.get(rootId);
    if (ids) ids.push(id);
    else groups.set(rootId, [id]);
  }
  return groups;
}

/**
 * Incremental layout: roots that did not change reuse their previous entries
 * (same objects, no traversal of their subtrees), while changed/new roots are
 * resolved again. Falls back to a full layout when a changed id cannot be
 * matched to a current root.
 */
export function updateLayout(doc: DesignDoc, previous: Map<string, LayoutEntry>, changedRoots: ReadonlySet<string>): Map<string, LayoutEntry> {
  const currentRoots = new Set(doc.root.map((root) => root.id));
  const changed = new Set<string>();
  for (const id of changedRoots) {
    const entry = previous.get(id);
    const rootId = currentRoots.has(id) ? id : entry && rootIdOf(entry, previous);
    if (!rootId) return computeLayout(doc);
    changed.add(rootId);
  }
  const entries = new Map(previous);
  const groups: Groups = new Map();
  for (const [rootId, ids] of LAYOUT_GROUPS.get(previous) ?? groupByRoot(previous)) {
    if (currentRoots.has(rootId) && !changed.has(rootId)) groups.set(rootId, ids);
    else for (const id of ids) entries.delete(id);
  }
  for (const root of doc.root) if (!groups.has(root.id)) groups.set(root.id, visitRoot(root, entries));
  LAYOUT_GROUPS.set(entries, groups);
  return entries;
}
