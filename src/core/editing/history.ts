// Short, readable labels for undo steps ("Moved 3 layers", "Changed fill",
// "Imported form"), inferred from what changed between two document snapshots.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { ENGLISH_STEPS, type StepTexts } from "./step-texts.ts";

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

function topmost(ids: string[], map: Map<string, NodeInfo>): string[] {
  const all = new Set(ids);
  return ids.filter((id) => {
    const info = map.get(id);
    return !info || info.parentId === null || !all.has(info.parentId);
  });
}

/** Infers a short action label from two documents (explicit labels win). */
export function inferActionLabel(before: DesignDoc, after: DesignDoc, texts: StepTexts = ENGLISH_STEPS): string {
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
      if (tokensBefore[name] === undefined) return texts.addedToken(name);
      if (tokensAfter[name] === undefined) return texts.removedToken(name);
      return texts.changedToken(name);
    }
    if (tokenNames.length > 1) return texts.changedTokens(tokenNames.length);
    if (translationsChanged) return texts.editedTranslations();
    if (jsonformsData) return texts.editedFormSchema();
    if (nameChanged) return texts.renamedDesign();
    if (usesChanged) return texts.changedLibraries();
    if (guidesChanged) return texts.editedGuides();
    if (commentsChanged) return texts.editedComments();
    if (!same(before, after)) return texts.editedDesign();
    return texts.changedDesign();
  }

  const onlyParentOrOrder = changedNodes.length > 0 && [...changed.values()].every((keys) => keys.every((key) => key === "parent" || key === "order"));
  if (added.length > 0 && removed.length === 0 && changedNodes.length === 0) {
    if (added.length === 1) {
      const node = right.map.get(added[0])?.node;
      if (!node) return texts.addedLayer();
      if (node.type === "frame") return right.map.get(added[0])!.parentId === null ? texts.addedScreen(node.name) : texts.addedFrame(node.name);
      return texts.added(node.name);
    }
    return texts.addedLayers(added.length);
  }
  if (removed.length > 0 && added.length === 0 && changedNodes.length === 0) {
    if (removed.length === 1) {
      const node = left.map.get(removed[0])?.node;
      if (!node) return texts.deletedLayer();
      return node.type === "frame" ? texts.deletedScreen(node.name) : texts.deleted(node.name);
    }
    return texts.deletedLayers(removed.length);
  }
  if (added.length === 1 && removed.length === 0) {
    const addedNode = right.map.get(added[0])?.node;
    const movedToAdded = changedNodes.filter((id) => {
      const keys = changed.get(id) ?? [];
      return keys.includes("parent") && right.map.get(id)?.parentId === added[0] && keys.every((key) => ["parent", "order", "x", "y"].includes(key));
    });
    if (addedNode?.type === "frame" && movedToAdded.length > 0 && movedToAdded.length === changedNodes.length) {
      return addedNode.stack ? texts.stackedLayers(movedToAdded.length) : texts.groupedLayers(movedToAdded.length);
    }
  }
  if (added.length > 0 && onlyParentOrOrder) {
    const moved = [...changed.values()].filter((keys) => keys.includes("parent")).length;
    return texts.groupedLayers(moved);
  }
  if (removed.length > 0 && onlyParentOrOrder) return texts.ungroupedLayers();
  if (added.length === 0 && removed.length === 0 && changedNodes.length > 0) {
    const keys = new Set([...changed.values()].flat());
    const only = (...allowed: string[]): boolean => [...keys].every((key) => allowed.includes(key));
    if (only("x", "y")) return texts.movedLayers(changedNodes.length);
    if (only("w", "h")) return texts.resizedLayers(changedNodes.length);
    if (only("x", "y", "w", "h")) return texts.resizedLayers(changedNodes.length);
    if (only("fill")) return texts.changedFill();
    if (only("text", "runs")) return changedNodes.length === 1 ? texts.editedText() : texts.editedTexts(changedNodes.length);
    if (only("name")) {
      if (changedNodes.length === 1) return texts.renamedTo(right.map.get(changedNodes[0])!.node.name);
      return texts.renamedLayers(changedNodes.length);
    }
    if (only("textKey")) return texts.editedTranslations();
    if (only("textColor", "fontSize", "fontWeight", "align", "fontFamily", "lineHeight", "letterSpacing")) return texts.changedTextStyle();
    if (only("radius", "opacity", "border", "shadow")) return texts.changedStyle();
    if (only("link")) return texts.changedLink();
    if (only("visible")) return texts.changedVisibility();
    if (only("locked")) return texts.changedLock();
    if (only("icon")) return texts.changedIcon();
    if (only("image")) return texts.changedPicture();
    if (only("imageFit", "imageFocus", "imageCrop")) return texts.changedPictureFit();
    if (only("sizing", "minW", "maxW", "minH", "maxH")) return texts.changedSizing();
    if (only("clip")) return texts.changedClipping();
    if (only("stack")) return texts.changedStack();
    if (only("screen")) return texts.changedScreenSettings();
    if (only("resize", "hideOn")) return texts.changedResponsiveRules();
    if (only("jsonforms", "formSchema")) return texts.editedForm();
    if (only("parent", "order")) return texts.arrangedLayers();
    if (only("master", "component", "properties", "props", "slot")) return texts.changedComponent();
    return texts.changedLayers(changedNodes.length);
  }
  if (added.length > 0 && removed.length > 0) {
    if (changedNodes.length === 0 && onlyParentOrOrder) return texts.groupedLayers(changedNodes.length);
    return texts.editedLayers(added.length + removed.length + changedNodes.length);
  }
  const touched = changedNodes.length + added.length + removed.length;
  return changedNodes.length === 1 && added.length === 0 && removed.length === 0 ? texts.changedLayer() : texts.editedLayers(touched);
}
