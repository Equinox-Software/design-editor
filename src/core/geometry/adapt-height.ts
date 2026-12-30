// The second pass of adapting a screen: sharing out a new height among the layers.

import { sum } from "../../shared/numbers.ts";
import type { DesignNode } from "../design/model.ts";
import { stackPadding, sizeMode, hugHeight } from "./sizing.ts";
import { isBox, STRETCH_SHARE, verticalRule } from "./resize-rules.ts";

export function adaptHeight(node: DesignNode, h: number): DesignNode {
  const change = h - node.h;
  if (change === 0) return node;
  if (node.children.length === 0) return { ...node, h };
  return { ...node, h, children: node.stack ? stretchStackHeights(node, change) : node.children.map((child) => moveToHeight(node, child, change)) };
}

function stretchStackHeights(parent: DesignNode, change: number): DesignNode[] {
  const { dir, gap, wrap } = parent.stack!;
  const pad = stackPadding(parent.stack!);
  const inner = parent.h - pad.top - pad.bottom;
  const visible = parent.children.filter((child) => child.visible);
  if (dir === "row") {
    if (wrap) return parent.children;
    return parent.children.map((child) => {
      const mode = sizeMode(child, "y");
      if (mode === "fill" || (parent.stack!.align === "stretch" && mode !== "hug" && child.sizing?.y === undefined)) return adaptHeight(child, inner);
      if (mode === "hug") return { ...child, h: hugHeight(child, child.w) };
      if (child.sizing?.y === "fixed") return child;
      const stretches = child.resize?.y ? child.resize.y === "stretch" : isBox(child) && Math.abs(child.h - inner) <= 1;
      return stretches ? adaptHeight(child, Math.max(1, child.h + change)) : child;
    });
  }
  const fills = visible.filter((child) => sizeMode(child, "y") === "fill");
  if (fills.length > 0) {
    const fixedHeight = sum(visible.filter((child) => sizeMode(child, "y") !== "fill").map((child) => child.h));
    const share = Math.max(1, (inner - gap * Math.max(0, visible.length - 1) - fixedHeight) / fills.length);
    return parent.children.map((child) =>
      fills.includes(child) ? adaptHeight(child, share) : sizeMode(child, "y") === "hug" ? { ...child, h: hugHeight(child, child.w) } : child,
    );
  }
  const chosen = visible.filter((child) => child.resize?.y === "stretch");
  const filled = Math.abs(sum(visible.map((child) => child.h)) + gap * (visible.length - 1) - inner) <= 1;
  const stretching = chosen.length > 0 || !filled ? chosen : visible.filter((child) => isBox(child) && !child.resize?.y && child.h >= inner * STRETCH_SHARE);
  return parent.children.map((child) => (stretching.includes(child) ? adaptHeight(child, Math.max(1, child.h + change / stretching.length)) : child));
}

function moveToHeight(parent: DesignNode, child: DesignNode, change: number): DesignNode {
  switch (verticalRule(parent.h, child)) {
    case "stretch":
      return adaptHeight(child, Math.max(1, child.h + change));
    case "center":
      return { ...child, y: child.y + change / 2 };
    case "bottom":
      return { ...child, y: child.y + change };
    default:
      return child;
  }
}
