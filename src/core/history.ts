// Short, readable labels for undo steps ("Moved 3 layers", "Changed fill",
// "Imported form"), inferred from what changed between two document snapshots.

import type { DesignDoc, DesignNode } from "./model.ts";

export interface HistoryItem {
  /** Timeline state index: 0 is the start, 1 after the first action, ... */
  index: number;
  label: string;
  time: number | null;
  current: boolean;
}

interface NodeInfo {
  node: DesignNode;
  parentId: string | null;
  index: number;
}

const NODE_FIELDS: Array<keyof DesignNode> = [
  "type",
  "name",
  "x",
  "y",
  "w",
  "h",
  "fill",
  "radius",
  "opacity",
  "border",
  "shadow",
  "visible",
  "locked",
  "stack",
  "text",
  "fontSize",
  "fontWeight",
  "textColor",
  "align",
  "jsonforms",
  "icon",
  "image",
  "link",
  "screen",
  "resize",
  "hideOn",
  "component",
  "formSchema",
  "source",
  "selector",
  "liveUrl",
  "master",
  "instance",
  "part",
  "sizing",
  "minW",
  "maxW",
  "minH",
  "maxH",
  "clip",
  "fontFamily",
  "lineHeight",
  "letterSpacing",
  "textKey",
  "runs",
  "imageFit",
  "imageFocus",
  "imageCrop",
  "properties",
  "props",
  "slot",
];

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

function collect(doc: DesignDoc): { map: Map<string, NodeInfo>; order: string[] } {
  const map = new Map<string, NodeInfo>();
  const order: string[] = [];
  const visit = (nodes: DesignNode[], parentId: string | null): void => {
    nodes.forEach((node, index) => {
      map.set(node.id, { node, parentId, index });
      order.push(node.id);
      visit(node.children, node.id);
    });
  };
  visit(doc.root, null);
  return { map, order };
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function topmost(ids: string[], map: Map<string, NodeInfo>): string[] {
  const all = new Set(ids);
  return ids.filter((id) => {
    const info = map.get(id);
    return !info || info.parentId === null || !all.has(info.parentId);
  });
}

/** Infers a short action label from two documents (explicit labels win). */
export function inferActionLabel(before: DesignDoc, after: DesignDoc): string {
  const left = collect(before);
  const right = collect(after);
  const addedIds: string[] = [];
  const removedIds: string[] = [];
  for (const id of right.order) if (!left.map.has(id)) addedIds.push(id);
  for (const id of left.order) if (!right.map.has(id)) removedIds.push(id);
  const changed = new Map<string, string[]>();
  for (const id of right.order) {
    const from = left.map.get(id);
    const to = right.map.get(id);
    if (!from || !to) continue;
    const keys: string[] = [];
    for (const field of NODE_FIELDS) if (!same(from.node[field], to.node[field])) keys.push(field);
    if (from.parentId !== to.parentId) keys.push("parent");
    if (from.parentId === to.parentId && from.index !== to.index) keys.push("order");
    if (keys.length > 0) changed.set(id, keys);
  }

  const added = topmost(addedIds, right.map);
  const removed = topmost(removedIds, left.map);
  const changedNodes = [...changed.keys()];

  const tokensBefore = before.tokens ?? {};
  const tokensAfter = after.tokens ?? {};
  const tokenNames = [...new Set([...Object.keys(tokensBefore), ...Object.keys(tokensAfter)])].filter((name) => tokensBefore[name] !== tokensAfter[name]);
  const commentsChanged = !same(before.comments ?? [], after.comments ?? []);
  const guidesChanged = !same(before.guides ?? [], after.guides ?? []);
  const nameChanged = before.name !== after.name;
  const usesChanged = !same(before.uses ?? [], after.uses ?? []);
  const jsonformsData = !same(before.jsonforms?.dataSchema, after.jsonforms?.dataSchema);
  const jsonformsMessages = !same(before.jsonforms?.messages, after.jsonforms?.messages);

  const translationsChanged = jsonformsMessages || !same(before.i18n, after.i18n);

  if (added.length === 0 && removed.length === 0 && changedNodes.length === 0) {
    if (tokenNames.length === 1) {
      const name = tokenNames[0];
      if (tokensBefore[name] === undefined) return `Added token ${name}`;
      if (tokensAfter[name] === undefined) return `Removed token ${name}`;
      return `Changed token ${name}`;
    }
    if (tokenNames.length > 1) return `Changed ${tokenNames.length} tokens`;
    if (translationsChanged) return "Edited translations";
    if (jsonformsData) return "Edited form schema";
    if (nameChanged) return "Renamed design";
    if (usesChanged) return "Changed libraries";
    if (guidesChanged) return "Edited guides";
    if (commentsChanged) return "Edited comments";
    if (!same(before, after)) return "Edited design";
    return "Changed design";
  }

  const onlyParentOrOrder = changedNodes.length > 0 && [...changed.values()].every((keys) => keys.every((key) => key === "parent" || key === "order"));
  if (added.length > 0 && removed.length === 0 && changedNodes.length === 0) {
    if (added.length === 1) {
      const node = right.map.get(added[0])?.node;
      if (!node) return "Added layer";
      if (node.type === "frame") return right.map.get(added[0])!.parentId === null ? `Added screen "${node.name}"` : `Added frame "${node.name}"`;
      return `Added "${node.name}"`;
    }
    return `Added ${plural(added.length, "layer", "layers")}`;
  }
  if (removed.length > 0 && added.length === 0 && changedNodes.length === 0) {
    if (removed.length === 1) {
      const node = left.map.get(removed[0])?.node;
      if (!node) return "Deleted layer";
      return node.type === "frame" ? `Deleted screen "${node.name}"` : `Deleted "${node.name}"`;
    }
    return `Deleted ${plural(removed.length, "layer", "layers")}`;
  }
  if (added.length === 1 && removed.length === 0) {
    const addedNode = right.map.get(added[0])?.node;
    const movedToAdded = changedNodes.filter((id) => {
      const keys = changed.get(id) ?? [];
      return keys.includes("parent") && right.map.get(id)?.parentId === added[0] && keys.every((key) => ["parent", "order", "x", "y"].includes(key));
    });
    if (addedNode?.type === "frame" && movedToAdded.length > 0 && movedToAdded.length === changedNodes.length) {
      return `${addedNode.stack ? "Stacked" : "Grouped"} ${plural(movedToAdded.length, "layer", "layers")}`;
    }
  }
  if (added.length > 0 && onlyParentOrOrder) {
    const moved = [...changed.values()].filter((keys) => keys.includes("parent")).length;
    return `Grouped ${plural(moved, "layer", "layers")}`;
  }
  if (removed.length > 0 && onlyParentOrOrder) return "Ungrouped layers";
  if (added.length === 0 && removed.length === 0 && changedNodes.length > 0) {
    const keys = new Set([...changed.values()].flat());
    const only = (...allowed: string[]): boolean => [...keys].every((key) => allowed.includes(key));
    if (only("x", "y")) return `Moved ${plural(changedNodes.length, "layer", "layers")}`;
    if (only("w", "h")) return `Resized ${plural(changedNodes.length, "layer", "layers")}`;
    if (only("x", "y", "w", "h")) return `Resized ${plural(changedNodes.length, "layer", "layers")}`;
    if (only("fill")) return "Changed fill";
    if (only("text", "runs")) return changedNodes.length === 1 ? "Edited text" : `Edited ${changedNodes.length} texts`;
    if (only("name")) {
      if (changedNodes.length === 1) return `Renamed to "${right.map.get(changedNodes[0])!.node.name}"`;
      return `Renamed ${plural(changedNodes.length, "layer", "layers")}`;
    }
    if (only("textKey")) return "Edited translations";
    if (only("textColor", "fontSize", "fontWeight", "align", "fontFamily", "lineHeight", "letterSpacing")) return "Changed text style";
    if (only("radius", "opacity", "border", "shadow")) return "Changed style";
    if (only("link")) return "Changed link";
    if (only("visible")) return "Changed visibility";
    if (only("locked")) return "Changed lock";
    if (only("icon")) return "Changed icon";
    if (only("image")) return "Changed picture";
    if (only("imageFit", "imageFocus", "imageCrop")) return "Changed picture fit";
    if (only("sizing", "minW", "maxW", "minH", "maxH")) return "Changed sizing";
    if (only("clip")) return "Changed clipping";
    if (only("stack")) return "Changed stack";
    if (only("screen")) return "Changed screen settings";
    if (only("resize", "hideOn")) return "Changed responsive rules";
    if (only("jsonforms", "formSchema")) return "Edited form";
    if (only("parent", "order")) return "Arranged layers";
    if (only("master", "component", "properties", "props", "slot")) return "Changed component";
    return `Changed ${plural(changedNodes.length, "layer", "layers")}`;
  }
  if (added.length > 0 && removed.length > 0) {
    if (changedNodes.length === 0 && onlyParentOrOrder) return `Grouped ${plural(changedNodes.length, "layer", "layers")}`;
    return `Edited ${plural(added.length + removed.length + changedNodes.length, "layer", "layers")}`;
  }
  const touched = changedNodes.length + added.length + removed.length;
  return changedNodes.length === 1 && added.length === 0 && removed.length === 0 ? "Changed layer" : `Edited ${plural(touched, "layer", "layers")}`;
}
