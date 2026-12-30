// Where layers dragged in the layers panel land. The panel lists the topmost
// layer first, so "above" a row means later in the document. Pure data, no DOM.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { findNode, findParent, siblingsOf, walkNodes } from "../design/model.ts";
import { instanceAround } from "../components/instances.ts";
import { isFormField } from "../jsonforms/controls.ts";

export interface ListedLayer {
  id: string;
  depth: number;
  /** Its children are listed below it. */
  isOpen: boolean;
}

export interface LayerDrop {
  parentId: string | null;
  /** Position among the parent's children that are not dragged. */
  index: number;
  /** The row the place is shown at, and on which side. */
  rowId: string;
  side: "above" | "below" | "inside";
  /** Depth the dropped layers will have. */
  depth: number;
}

/** Whether layers may become children of a frame, or of the canvas for null. */
function canDropInto(doc: DesignDoc, moving: string[], parentId: string | null): boolean {
  const layers = moving.flatMap((id) => findNode(doc.root, id) ?? []);
  if (parentId === null) return true;
  // A screen inside another frame would stop being a screen.
  if (layers.some((node) => node.type === "frame" && doc.root.includes(node))) return false;
  if (layers.some((node) => findNode([node], parentId))) return false;
  if (instanceAround(doc, parentId)) return false;
  const parent = findNode(doc.root, parentId);
  if (parent?.type !== "frame" || isFormField(parent)) return false;
  const around = new Set<string>();
  for (let node: DesignNode | null = findNode(doc.root, parentId); node; node = findParent(doc.root, node.id)) if (node.master) around.add(node.master);
  let containsItself = false;
  walkNodes(layers, (node) => {
    if (node.instance && around.has(node.instance)) containsItself = true;
  });
  return !containsItself;
}

/** Whether a layer can be dragged at all: the parts of a copy follow the main version. */
export function canDrag(doc: DesignDoc, id: string): boolean {
  const copy = instanceAround(doc, id);
  return copy === null || copy.id === id;
}

const EDGE = 0.28;

/**
 * The place for a pointer over a row: `at` is how far down the row it is
 * (0 to 1), `depth` how far to the right it points. Pointing further left
 * below the last layer of a frame leaves that frame.
 */
export function layerDropAt(doc: DesignDoc, rows: ListedLayer[], rowIndex: number, at: number, depth: number, moving: string[]): LayerDrop | null {
  const row = rows[rowIndex];
  const node = row && findNode(doc.root, row.id);
  if (!node) return null;
  const dragged = new Set(moving);
  const indexIn = (siblings: DesignNode[], id: string): number =>
    siblings.filter((other) => !dragged.has(other.id) || other.id === id).findIndex((other) => other.id === id);
  const check = (drop: LayerDrop): LayerDrop | null => (canDropInto(doc, moving, drop.parentId) ? drop : null);

  const canHold = node.type === "frame" && !dragged.has(node.id) && canDropInto(doc, moving, node.id);
  if (canHold && at > EDGE && at < 1 - EDGE)
    return { parentId: node.id, index: remaining(node.children, dragged), rowId: row.id, side: "inside", depth: row.depth + 1 };
  if (at >= 0.5 && row.isOpen && canHold)
    return { parentId: node.id, index: remaining(node.children, dragged), rowId: row.id, side: "below", depth: row.depth + 1 };

  if (at < 0.5) {
    const parent = findParent(doc.root, node.id);
    return check({
      parentId: parent?.id ?? null,
      index: indexIn(siblingsOf(doc, node.id), node.id) + (dragged.has(node.id) ? 0 : 1),
      rowId: row.id,
      side: "above",
      depth: row.depth,
    });
  }
  let target = node;
  let level = row.depth;
  const isLast = (rows[rowIndex + 1]?.depth ?? 0) < row.depth;
  const lowest = rows[rowIndex + 1]?.depth ?? 0;
  while (isLast && level > Math.max(depth, lowest)) {
    const parent = findParent(doc.root, target.id);
    if (!parent) break;
    target = parent;
    level -= 1;
  }
  const parent = findParent(doc.root, target.id);
  return check({ parentId: parent?.id ?? null, index: indexIn(siblingsOf(doc, target.id), target.id), rowId: row.id, side: "below", depth: level });
}

const remaining = (children: DesignNode[], dragged: Set<string>): number => children.filter((child) => !dragged.has(child.id)).length;
