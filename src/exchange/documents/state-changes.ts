// How a state of a screen differs from another one, in words for a reader.

import type { DesignNode } from "../../core/design/model.ts";
import { layerChanges } from "../../core/editing/compare.ts";

/** How a state differs from the first one of its screen. */
export interface StateChanges {
  shown: string[];
  hidden: string[];
  changed: string[];
}

const MOST_CHANGES = 8;

/** What a reader sees differently in another state: texts by their words, other layers by name. */
export function changesBetween(before: DesignNode, after: DesignNode): StateChanges {
  const found: StateChanges = { shown: [], hidden: [], changed: [] };
  const nameOf = (node: DesignNode): string => (node.type === "text" && node.text.trim() ? `“${node.text.trim()}”` : node.name);
  const put = (list: string[], text: string): void => void (!list.includes(text) && list.push(text));
  for (const { kind, before: was, after: is } of layerChanges(before, after)) {
    if (kind === "added") {
      if (is!.visible) put(found.shown, nameOf(is!));
    } else if (kind === "removed") {
      if (was!.visible) put(found.hidden, nameOf(was!));
    } else if (was!.visible !== is!.visible) put(is!.visible ? found.shown : found.hidden, nameOf(is!));
    else if (was!.text !== is!.text) put(found.changed, `${nameOf(was!)} → ${nameOf(is!)}`);
    else if (was!.fill !== is!.fill || was!.textColor !== is!.textColor) put(found.changed, `${nameOf(is!)}: color`);
  }
  for (const list of [found.shown, found.hidden, found.changed])
    if (list.length > MOST_CHANGES) list.splice(MOST_CHANGES, list.length, `and ${list.length - MOST_CHANGES} more`);
  return found;
}
