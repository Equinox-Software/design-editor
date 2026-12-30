import type { Bounds } from "./box.ts";
import type { LayoutEntry } from "./layout.ts";
import { type DesignDoc, type DesignNode, clipsContent } from "../design/model.ts";

/** Rectangle of the deepest, topmost node under the world point. Frames clip their children. */
export function hitTest(layout: Map<string, LayoutEntry>, doc: DesignDoc, x: number, y: number): LayoutEntry | null {
  const isIn = (box: Bounds): boolean => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  const visit = (nodes: DesignNode[], clip: Bounds | null): LayoutEntry | null => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (!node.visible || node.locked) continue;
      const entry = layout.get(node.id);
      if (!entry) continue;
      if (clip && !isIn(clip)) continue;
      if (!isIn(entry)) {
        // An unclipped frame lets children that stick out be picked too.
        if (!clipsContent(node) && node.children.length > 0) {
          const deeper = visit(node.children, clip);
          if (deeper) return deeper;
        }
        continue;
      }
      // Frames clip their content by default, so children are only hittable inside them.
      const childClip = clipsContent(node) ? entry : clip;
      const deeper = visit(node.children, childClip);
      return deeper ?? entry;
    }
    return null;
  };
  return visit(doc.root, null);
}
