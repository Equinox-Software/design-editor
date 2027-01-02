// Layers that are there but show nothing.

import type { DesignNode } from "../design/model.ts";
import { walkNodes } from "../design/tree.ts";
import { addFinding, type CheckRun } from "./check-run.ts";

export function checkEmptyLayers(run: CheckRun, screen: DesignNode, where: string): void {
  walkNodes([screen], (node) => {
    const entry = run.layout.get(node.id)!;
    const says =
      entry.w <= 0 || entry.h <= 0 ? `has the size ${entry.w} × ${entry.h}` : node.type === "icon" && !node.icon ? "is an icon without a picture" : null;
    if (says && node.visible)
      addFinding(run, "Layout", "warning", `${where}: "${node.name}" ${says} and shows nothing`, node.id, { layer: node.name, screen: where });
  });
}
