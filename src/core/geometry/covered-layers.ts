import type { DesignNode } from "../design/model.ts";
import { contains, overlaps } from "./box.ts";
import { isBox } from "./resize-rules.ts";

/**
 * Labels are often drawn over a card instead of inside it. For adapting, a
 * layer that lies completely on a box below it becomes that box's child, so
 * both move and grow together.
 */
export function nestCovered(children: DesignNode[]): DesignNode[] {
  const owner = new Map<DesignNode, DesignNode>();
  const belongsTo = (node: DesignNode, box: DesignNode): boolean => {
    for (let at = owner.get(node); at; at = owner.get(at)) if (at === box) return true;
    return false;
  };
  children.forEach((child, index) => {
    if (!child.visible || child.resize) return;
    for (let below = index - 1; below >= 0; below -= 1) {
      const box = children[below];
      if (!box.visible || !overlaps(box, child)) continue;
      if (isBox(box) && !box.stack && contains(box, child)) {
        const between = children.slice(below + 1, index).filter((node) => node.visible && overlaps(node, child));
        if (between.every((node) => belongsTo(node, box))) owner.set(child, box);
        return;
      }
    }
  });
  if (owner.size === 0) return children;
  const withOwned = (node: DesignNode): DesignNode => {
    const owned = children.filter((child) => owner.get(child) === node);
    if (owned.length === 0) return node;
    return { ...node, children: [...node.children, ...owned.map((child) => ({ ...withOwned(child), x: child.x - node.x, y: child.y - node.y }))] };
  };
  return children.filter((child) => !owner.has(child)).map(withOwned);
}
