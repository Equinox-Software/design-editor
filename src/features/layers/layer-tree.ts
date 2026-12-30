// Which layers the panel lists: what is folded, and what fits the filter.

import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";

export interface TreeLayer {
  node: DesignNode;
  depth: number;
}

const collapsed = new Set<string>();
/** Another number whenever a layer is folded or unfolded, or the filter changes. */
let revision = 0;

export const isCollapsed = (id: string): boolean => collapsed.has(id);
export const treeKey = (editor: Editor): string => `${editor.docRevision}:${revision}`;
export const filterChanged = (): void => void (revision += 1);

export function toggleCollapsed(editor: Editor, id: string): void {
  if (!collapsed.delete(id)) collapsed.add(id);
  revision += 1;
  editor.emit();
}

export function expandLayer(editor: Editor, id: string): void {
  if (collapsed.has(id)) toggleCollapsed(editor, id);
}

/** Layers whose name or an ancestor's or descendant's name contains the filter. */
function filterLayers(nodes: DesignNode[], filter: string): Set<string> {
  const shown = new Set<string>();
  const visit = (node: DesignNode, inside: boolean): boolean => {
    const matches = inside || node.name.toLowerCase().includes(filter);
    const below = node.children.map((child) => visit(child, matches)).some(Boolean);
    if (matches || below) shown.add(node.id);
    return matches || below;
  };
  for (const node of nodes) visit(node, false);
  return shown;
}

/** The layers from top to bottom, topmost first like in every design tool. A filter also finds folded ones. */
export function treeLayers(roots: DesignNode[], filter: string): TreeLayer[] {
  const shown = filter ? filterLayers(roots, filter) : null;
  const layers: TreeLayer[] = [];
  const visit = (nodes: DesignNode[], depth: number): void => {
    for (const node of nodes.toReversed()) {
      if (shown && !shown.has(node.id)) continue;
      layers.push({ node, depth });
      if (shown || !collapsed.has(node.id)) visit(node.children, depth + 1);
    }
  };
  visit(roots, 0);
  return layers;
}
