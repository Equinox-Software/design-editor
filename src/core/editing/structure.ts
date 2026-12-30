// Edits of the layer tree that keep layers where they are on the canvas:
// grouping, moving into another frame, even spacing. Pure data, no DOM.

import { type DesignDoc, type DesignNode, createNode } from "../design/model.ts";
import { isFormField } from "../jsonforms/controls.ts";
import { computeLayout, type LayoutEntry } from "../geometry/layout.ts";
import { findNode, findParent, insertNode, removeNode, siblingsOf, walkNodes } from "../design/tree.ts";
import { boundsOf } from "../geometry/box.ts";

/** Drops ids whose ancestor is in the list as well. */
export function topMostIds(doc: DesignDoc, ids: Iterable<string>): string[] {
  const wanted = new Set(ids);
  const result: string[] = [];
  const visit = (nodes: DesignNode[]): void => {
    for (const node of nodes) {
      if (wanted.has(node.id)) result.push(node.id);
      else visit(node.children);
    }
  };
  visit(doc.root);
  return result;
}

/** Wraps layers of one parent in a new frame; null when they do not share a parent. */
export function groupLayers(doc: DesignDoc, ids: string[]): string | null {
  const members = topMostIds(doc, ids);
  const layout = computeLayout(doc);
  const entries = members.flatMap((id) => layout.get(id) ?? []);
  const bounds = boundsOf(entries);
  const parentId = entries[0]?.parentId ?? null;
  if (!bounds || entries.some((entry) => entry.parentId !== parentId)) return null;
  // A screen inside a group would stop being a screen.
  if (parentId === null && entries.some((entry) => entry.node.type === "frame")) return null;

  const siblings = siblingsOf(doc, members[0]);
  const parent = parentId ? layout.get(parentId)! : { x: 0, y: 0 };
  const top = Math.max(...members.map((id) => siblings.findIndex((node) => node.id === id)));
  const group = createNode("frame", { name: "Group", x: bounds.x - parent.x, y: bounds.y - parent.y, w: bounds.w, h: bounds.h, fill: "none", radius: 0 });
  group.children = entries.map(({ node, x, y }) => Object.assign(node, { x: x - bounds.x, y: y - bounds.y }));
  siblings.splice(top + 1, 0, group);
  const grouped = new Set(members);
  siblings.splice(0, siblings.length, ...siblings.filter((node) => !grouped.has(node.id)));
  return group.id;
}

/** Replaces a frame by its children; empty when the layer has none. */
export function ungroupLayer(doc: DesignDoc, id: string): string[] {
  const group = findNode(doc.root, id);
  if (!group || group.children.length === 0) return [];
  const layout = computeLayout(doc);
  const parentId = layout.get(id)!.parentId;
  const parent = parentId ? layout.get(parentId)! : { x: 0, y: 0 };
  const siblings = siblingsOf(doc, id);
  const children = group.children.map((child) => {
    const entry = layout.get(child.id)!;
    return Object.assign(child, { x: entry.x - parent.x, y: entry.y - parent.y });
  });
  siblings.splice(siblings.indexOf(group), 1, ...children);
  return children.map((child) => child.id);
}

/** Spaces layers evenly between the outermost two. */
export function distributeLayers(doc: DesignDoc, ids: string[], axis: "x" | "y"): void {
  const layout = computeLayout(doc);
  const size = axis === "x" ? "w" : "h";
  const entries = ids.flatMap((id) => layout.get(id) ?? []).sort((a, b) => a[axis] - b[axis]);
  if (entries.length < 3) return;
  const last = entries.at(-1)!;
  const span = last[axis] + last[size] - entries[0][axis];
  const gap = (span - entries.reduce((total, entry) => total + entry[size], 0)) / (entries.length - 1);
  let cursor = entries[0][axis];
  for (const entry of entries) {
    entry.node[axis] += Math.round(cursor) - entry[axis];
    cursor += entry[size] + gap;
  }
}

export interface DropPlace {
  /** Frame the layers land in; null is the canvas itself. */
  parentId: string | null;
  /** Position among the frame's other children, for stacks. */
  index?: number;
  /** Where a stack will insert the layers, in world coordinates. */
  line?: { x: number; y: number; w: number; h: number };
}

/** The frame under a point that dragged layers would land in. */
export function dropPlace(doc: DesignDoc, layout: Map<string, LayoutEntry>, dragged: string[], x: number, y: number): DropPlace {
  const moving = new Set(dragged);
  let frame: LayoutEntry | null = null;
  const visit = (nodes: DesignNode[]): boolean => {
    for (const node of nodes.toReversed()) {
      const entry = layout.get(node.id);
      if (!entry || !node.visible || moving.has(node.id)) continue;
      if (x < entry.x || x > entry.x + entry.w || y < entry.y || y > entry.y + entry.h) continue;
      if (isFormField(node)) return true;
      if (node.type === "frame") frame = entry;
      if (visit(node.children) || node.type === "frame") return true;
    }
    return false;
  };
  visit(doc.root);
  if (!frame) return { parentId: null };
  const { node } = frame as LayoutEntry;
  return node.stack ? { parentId: node.id, ...stackSlot(node, layout, moving, x, y) } : { parentId: node.id };
}

function stackSlot(parent: DesignNode, layout: Map<string, LayoutEntry>, moving: Set<string>, x: number, y: number): Pick<DropPlace, "index" | "line"> {
  const isRow = parent.stack!.dir === "row";
  const others = parent.children.filter((child) => !moving.has(child.id));
  const entries = others.map((child) => layout.get(child.id)!);
  const passed = (entry: LayoutEntry): boolean => {
    if (!isRow) return y > entry.y + entry.h / 2;
    return parent.stack!.wrap && y > entry.y + entry.h ? true : y >= entry.y && x > entry.x + entry.w / 2;
  };
  let index = 0;
  entries.forEach((entry, at) => {
    if (entry.node.visible && passed(entry)) index = at + 1;
  });
  const frame = layout.get(parent.id)!;
  const { gap, pad } = parent.stack!;
  const next = entries[index];
  const previous = entries[index - 1];
  const beside = next ?? previous;
  if (!beside)
    return {
      index,
      line: isRow
        ? { x: frame.x + pad, y: frame.y + pad, w: 0, h: Math.max(0, frame.h - pad * 2) }
        : { x: frame.x + pad, y: frame.y + pad, w: Math.max(0, frame.w - pad * 2), h: 0 },
    };
  if (isRow) return { index, line: { x: next ? next.x - gap / 2 : previous.x + previous.w + gap / 2, y: beside.y, w: 0, h: beside.h } };
  return { index, line: { x: beside.x, y: next ? next.y - gap / 2 : previous.y + previous.h + gap / 2, w: beside.w, h: 0 } };
}

/** Moves layers into a frame (or onto the canvas) without changing where they are. */
export function moveInto(doc: DesignDoc, ids: string[], place: DropPlace): void {
  const layout = computeLayout(doc);
  const parent = place.parentId ? layout.get(place.parentId) : { x: 0, y: 0 };
  if (!parent) return;
  const moved = ids.flatMap((id) => {
    const entry = layout.get(id);
    const node = entry && (entry.parentId !== place.parentId || place.index !== undefined) ? removeNode(doc, id) : null;
    return entry && node ? [{ node, from: entry.parentId ? layout.get(entry.parentId)! : { x: 0, y: 0 } }] : [];
  });
  moved.forEach(({ node, from }, offset) => {
    node.x = Math.round(from.x + node.x - parent.x);
    node.y = Math.round(from.y + node.y - parent.y);
    insertNode(doc, node, place.parentId, place.index === undefined ? undefined : place.index + offset);
  });
}

/** Shows only the selected layers (with their children and ancestors) and hides the rest. */
export function hideOthers(doc: DesignDoc, ids: string[]): number {
  const wanted = new Set(ids);
  if (wanted.size === 0) return 0;
  const keep = new Set<string>();
  const visit = (node: DesignNode): boolean => {
    const selected = wanted.has(node.id);
    const below = node.children.map(visit).some(Boolean);
    if (selected) walkNodes(node.children, (child) => keep.add(child.id));
    if (selected || below) keep.add(node.id);
    return selected || below;
  };
  doc.root.forEach(visit);
  let changed = 0;
  walkNodes(doc.root, (node) => {
    const visible = keep.has(node.id);
    if (node.visible !== visible) {
      node.visible = visible;
      changed += 1;
    }
  });
  return changed;
}

/** Shows every hidden layer. */
export function showAllLayers(doc: DesignDoc): number {
  let changed = 0;
  walkNodes(doc.root, (node) => {
    if (!node.visible) {
      node.visible = true;
      changed += 1;
    }
  });
  return changed;
}

/** Locks or unlocks the given layers; returns how many changed. */
export function setLayersLocked(doc: DesignDoc, ids: string[], locked: boolean): number {
  let changed = 0;
  for (const id of ids) {
    const node = findNode(doc.root, id);
    if (!node) continue;
    if (!!node.locked === locked) continue;
    if (locked) node.locked = true;
    else delete node.locked;
    changed += 1;
  }
  return changed;
}

const TRAITS = ["type", "component", "instance", "icon", "fill", "textColor", "fontSize", "fontWeight"] as const;

/** The layers of the same kind and look, the layer itself included. */
export function similarLayers(doc: DesignDoc, node: DesignNode): string[] {
  const found: string[] = [];
  walkNodes(doc.root, (other) => {
    if (TRAITS.every((trait) => other[trait] === node[trait])) found.push(other.id);
  });
  return found;
}

/** Whether dragging a layer may move it to another frame: screens stay on the canvas. */
export function canChangeParent(doc: DesignDoc, id: string): boolean {
  const node = findNode(doc.root, id);
  return node !== null && (node.type !== "frame" || findParent(doc.root, id) !== null);
}
