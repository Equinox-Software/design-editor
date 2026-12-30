// The one-click changes that resolve a finding.

import type { DesignDoc } from "../design/model.ts";
import { findNode } from "../design/tree.ts";

/** A one-click change that resolves a finding, described as plain data. */
export type CheckFix =
  | { kind: "font-size"; label: string; size: number }
  | { kind: "fit-height"; label: string; height: number }
  | { kind: "target-size"; label: string; width: number; height: number }
  | { kind: "text-color"; label: string; color: string }
  /** Changes the layer behind the text or icon. */
  | { kind: "backdrop-color"; label: string; layerId: string; color: string }
  /** Changes the token itself, and with it every layer that uses it. */
  | { kind: "token-color"; label: string; token: string; color: string; layers: number }
  | { kind: "rename"; label: string; name: string }
  | { kind: "move"; label: string; x: number; y: number };

/** Sets fields that a fix asks for; false when they are like that already. */
function assign<T extends object>(target: T, values: Partial<T>): boolean {
  const keys = Object.keys(values) as Array<keyof T>;
  if (keys.every((key) => target[key] === values[key])) return false;
  Object.assign(target, values);
  return true;
}

/** Applies a one-click fix to the node it belongs to; false when the layer is gone or unchanged. */
export function applyCheckFix(doc: DesignDoc, nodeId: string, fix: CheckFix): boolean {
  if (fix.kind === "token-color") return Object.hasOwn(doc.tokens, fix.token) && assign(doc.tokens, { [fix.token]: fix.color });
  const node = findNode(doc.root, fix.kind === "backdrop-color" ? fix.layerId : nodeId);
  if (!node) return false;
  switch (fix.kind) {
    case "backdrop-color":
      return assign(node, { fill: fix.color });
    case "text-color":
      return assign(node, { textColor: fix.color });
    case "font-size":
      return assign(node, { fontSize: Math.max(node.fontSize, fix.size) });
    case "fit-height":
      return assign(node, { h: Math.max(node.h, fix.height) });
    case "target-size":
      return assign(node, { w: Math.max(node.w, fix.width), h: Math.max(node.h, fix.height) });
    case "rename":
      return assign(node, { name: fix.name });
    case "move":
      return assign(node, { x: fix.x, y: fix.y });
  }
}
