// Leaving out the layers a screen hides on a device.

import type { DesignNode, Device } from "../design/model.ts";
import { bottom, right } from "./box.ts";

/** Share of a side from which a layer takes all of it. */
const FULL_SHARE = 0.9;

export interface HiddenOn {
  /** Null when a layer only gets another size, whatever the screen. */
  device: Device | null;
  /** Remembers which subtrees hide something on this device. */
  hidden: WeakMap<DesignNode, boolean>;
}

function isHidden(node: DesignNode, device: Device | null): boolean {
  return device !== null && (node.hideOn?.includes(device) ?? false);
}

export function hidesAny(node: DesignNode, on: HiddenOn): boolean {
  if (on.device === null) return false;
  const cached = on.hidden.get(node);
  if (cached !== undefined) return cached;
  let hidden = isHidden(node, on.device);
  if (!hidden) {
    for (const child of node.children) {
      if (hidesAny(child, on)) {
        hidden = true;
        break;
      }
    }
  }
  on.hidden.set(node, hidden);
  return hidden;
}

/** Leaves out the layers hidden on the device; a full-height or full-width one gives its space back. */
export function withoutHidden(parent: DesignNode, device: Device | null): DesignNode {
  const hidden = parent.children.filter((child) => child.visible && isHidden(child, device));
  if (hidden.length === 0) return parent;
  let { w, h } = parent;
  let children = parent.children.map((child) => (hidden.includes(child) ? { ...child, visible: false } : child));
  if (!parent.stack) {
    for (const gone of hidden) {
      const fullHeight = gone.h >= parent.h * FULL_SHARE;
      if (fullHeight && gone.w < w && (gone.x <= 1 || right(gone) >= parent.w - 1)) {
        w -= gone.w;
        children = children.map((child) => (child.visible && child.x >= right(gone) - 1 ? { ...child, x: child.x - gone.w } : child));
      } else if (gone.w >= parent.w * FULL_SHARE && gone.h < h) {
        h -= gone.h;
        children = children.map((child) => (child.visible && child.y >= bottom(gone) - 1 ? { ...child, y: child.y - gone.h } : child));
      }
    }
  }
  return { ...parent, w, h, children };
}
