// Finding, adding and removing layers in the tree of a design.

import { type DesignNode, type DesignDoc, nextId } from "./model.ts";

/** Depth-first walk over the whole tree, parents before children. */
export function walkNodes(
  nodes: DesignNode[],
  fn: (node: DesignNode, parent: DesignNode | null, depth: number) => void,
  parent: DesignNode | null = null,
  depth = 0,
): void {
  for (const node of nodes) {
    fn(node, parent, depth);
    walkNodes(node.children, fn, node, depth + 1);
  }
}

export function findNode(root: DesignNode[], id: string): DesignNode | null {
  const visit = (nodes: DesignNode[]): DesignNode | null => {
    for (const node of nodes) {
      if (node.id === id) return node;
      const found = visit(node.children);
      if (found) return found;
    }
    return null;
  };
  return visit(root);
}

export function findParent(root: DesignNode[], id: string): DesignNode | null {
  const visit = (nodes: DesignNode[], parent: DesignNode | null): DesignNode | null => {
    for (const node of nodes) {
      if (node.id === id) return parent;
      const found = visit(node.children, node);
      if (found) return found;
    }
    return null;
  };
  return visit(root, null);
}

/** Siblings array that contains the node (root for top-level nodes). */
export function siblingsOf(doc: DesignDoc, id: string): DesignNode[] {
  const parent = findParent(doc.root, id);
  return parent ? parent.children : doc.root;
}

export function removeNode(doc: DesignDoc, id: string): DesignNode | null {
  const siblings = siblingsOf(doc, id);
  const index = siblings.findIndex((node) => node.id === id);
  if (index < 0) return null;
  return siblings.splice(index, 1)[0];
}

/** Inserts into a parent (or the root) at an optional index. */
export function insertNode(doc: DesignDoc, node: DesignNode, parentId: string | null, index?: number): void {
  const siblings = parentId ? (findNode(doc.root, parentId)?.children ?? doc.root) : doc.root;
  if (index === undefined || index < 0 || index > siblings.length) siblings.push(node);
  else siblings.splice(index, 0, node);
}

/** Deep copy with fresh ids everywhere, so the copy is independent. */
export function cloneNode(node: DesignNode): DesignNode {
  const copy = structuredClone(node);
  walkNodes([copy], (child) => {
    child.id = nextId();
  });
  return copy;
}

/** All nodes inside a frame subtree plus the frame itself. */
export function subtree(node: DesignNode): DesignNode[] {
  const out: DesignNode[] = [];
  walkNodes([node], (child) => out.push(child));
  return out;
}
