// A layer with its resolved place, and what can be found in it.

import { type DesignNode, textOfNode } from "../../core/design/model.ts";
import type { Bounds } from "../../core/geometry/box.ts";

/** Places are relative to the layer around. */
export interface PlacedNode extends Bounds {
  node: DesignNode;
  children: PlacedNode[];
}

export const textOf = ({ node }: PlacedNode): string => textOfNode(node).trim();

/** Everything below a layer, parents first, with places relative to that layer. */
export function insideOf(layer: PlacedNode): PlacedNode[] {
  const visit = (children: PlacedNode[], x: number, y: number): PlacedNode[] =>
    children.flatMap((child) => {
      const placed = { ...child, x: child.x + x, y: child.y + y };
      return [placed, ...visit(child.children, placed.x, placed.y)];
    });
  return visit(layer.children, 0, 0);
}

export const middle = ({ y, h }: Bounds): number => y + h / 2;

/** Sorted into lines from top to bottom, and each line from left to right. */
export function linesOf<T extends Bounds>(boxes: readonly T[]): T[][] {
  const lines: T[][] = [];
  for (const box of [...boxes].sort((a, b) => middle(a) - middle(b))) {
    const line = lines.at(-1);
    if (line && Math.abs(middle(line[0]) - middle(box)) <= Math.min(line[0].h, box.h) / 2) line.push(box);
    else lines.push([box]);
  }
  return lines.map((line) => line.sort((a, b) => a.x - b.x));
}
