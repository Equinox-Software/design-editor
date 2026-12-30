// Which layers stick out of their parent sideways.

import type { DesignNode } from "../design/model.ts";
import { stackChildBoxes } from "./stack-layout.ts";

/** Tells for every visible layer below a root whether it stays within the width of its parent. */
function visitFits(parent: DesignNode, visit: (child: DesignNode, fits: boolean) => void): void {
  const boxes = parent.stack ? stackChildBoxes(parent, parent.w, parent.h) : null;
  for (const child of parent.children) {
    if (!child.visible) continue;
    const x = boxes ? boxes.get(child.id)!.x : child.x;
    visit(child, x >= -0.5 && x + child.w <= parent.w + 0.5);
    visitFits(child, visit);
  }
}

/** Ids of visible layers mapped to whether they stay within the width of their parent. */
export function widthFits(root: DesignNode): Map<string, boolean> {
  const result = new Map<string, boolean>();
  visitFits(root, (child, fits) => void result.set(child.id, fits));
  return result;
}

/** Names of layers that fit their parent as drawn but stick out of it in the adapted copy. */
export function brokenLayers(original: DesignNode, adapted: DesignNode, before: ReadonlyMap<string, boolean> = widthFits(original)): string[] {
  const broken: string[] = [];
  visitFits(adapted, (child, fits) => {
    if (!fits && before.get(child.id)) broken.push(child.name);
  });
  return broken;
}
