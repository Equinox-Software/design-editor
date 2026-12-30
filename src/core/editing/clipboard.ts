// Copy and paste of layers as .slate text, so they also travel between files,
// browser tabs and a text editor. Pure data, no DOM.

import type { DesignDoc, DesignNode } from "../design/model.ts";
import { createNode } from "../design/model.ts";
import { parseDesign } from "../format/parse.ts";
import { serializeDesign } from "../format/serialize.ts";
import { computeLayout } from "../geometry/layout.ts";
import { topMostIds } from "./structure.ts";
import { DEFAULT_LINE_HEIGHT } from "../design/text-metrics.ts";
import { allTokens } from "../design/tokens.ts";
import { cloneNode, findNode, insertNode, walkNodes } from "../design/tree.ts";
import { boundsOf } from "../geometry/box.ts";

const PASTE_OFFSET = 16;

function usedTokens(doc: DesignDoc, nodes: DesignNode[]): Record<string, string> {
  const used: Record<string, string> = {};
  const tokens = allTokens(doc);
  const add = (value: string): void => {
    const name = value.startsWith("@") ? value.slice(1) : "";
    const token = tokens[name];
    if (token === undefined || used[name] !== undefined) return;
    used[name] = token;
    add(token);
  };
  walkNodes(nodes, (node) => {
    add(node.fill);
    add(node.textColor);
    if (node.border) add(node.border.color);
    for (const run of node.runs ?? []) if (run.color) add(run.color);
    for (const property of node.properties ?? []) {
      if (property.type === "color" && typeof property.default === "string") add(property.default);
    }
    for (const value of Object.values(node.props ?? {})) if (typeof value === "string") add(value);
  });
  return used;
}

function usedImages(doc: DesignDoc, nodes: DesignNode[]): Record<string, string> {
  const used: Record<string, string> = {};
  const add = (name: string | undefined): void => {
    const url = name === undefined ? undefined : (doc.images?.[name] ?? doc.library?.images?.[name]);
    if (name !== undefined && url !== undefined) used[name] = url;
  };
  walkNodes(nodes, (node) => {
    add(node.image);
    for (const property of node.properties ?? []) {
      if (property.type === "image" && typeof property.default === "string") add(property.default);
    }
    for (const value of Object.values(node.props ?? {})) if (typeof value === "string") add(value);
  });
  return used;
}

/** The selected layers with the tokens and pictures they use; empty when nothing is selected. */
export function copyLayers(doc: DesignDoc, ids: string[]): string {
  const layout = computeLayout(doc);
  const nodes = topMostIds(doc, ids).flatMap((id) => {
    const node = findNode(doc.root, id);
    const entry = layout.get(id);
    return node && entry ? [{ ...node, x: entry.x, y: entry.y }] : [];
  });
  return nodes.length === 0 ? "" : serializeDesign({ name: "Layers", tokens: usedTokens(doc, nodes), images: usedImages(doc, nodes), root: nodes });
}

export interface PasteTarget {
  /** Current selection; layers go into a selected frame or beside another selected layer. */
  selection: string[];
  /** World point the layers are centered on when their own place is not usable. */
  center: { x: number; y: number };
}

function parseClipboard(text: string): Pick<DesignDoc, "tokens" | "images" | "root"> | null {
  try {
    const parsed = parseDesign(text);
    if (parsed.root.length > 0) return parsed;
  } catch {
    // Anything that is not .slate source is pasted as a text layer.
  }
  const content = text.trim();
  if (!content) return null;
  const lines = content.split(/\r?\n/);
  const node = createNode("text", { name: lines[0].slice(0, 40), text: lines.join("\n"), w: 280, h: Math.ceil(lines.length * 16 * DEFAULT_LINE_HEIGHT) });
  return { tokens: {}, root: [node] };
}

/** Adds copied layers (or plain text) to the document and returns the new ids. */
export function pasteLayers(doc: DesignDoc, text: string, { selection, center }: PasteTarget): string[] {
  const source = parseClipboard(text);
  if (!source) return [];
  const layout = computeLayout(doc);
  const nodes = source.root.map(cloneNode);

  const selected = selection.length === 1 ? findNode(doc.root, selection[0]) : null;
  const isCopySource =
    selected !== null && nodes.some((node) => node.name === selected.name && node.type === selected.type && node.w === selected.w && node.h === selected.h);
  const parentId = selected ? (selected.type === "frame" && !isCopySource ? selected.id : (layout.get(selected.id)?.parentId ?? null)) : null;
  const parent = parentId ? layout.get(parentId)! : null;

  const box = boundsOf(nodes.map((node) => ({ node, parentId: null, depth: 0, x: node.x, y: node.y, w: node.w, h: node.h })))!;
  const area = parent ?? { x: center.x, y: center.y, w: 0, h: 0 };
  const occupied = siblingsOfParent(doc, parentId).flatMap((node) => layout.get(node.id) ?? []);
  let dx = 0;
  let dy = 0;
  const inside = parent && box.x >= parent.x && box.y >= parent.y && box.x + box.w <= parent.x + parent.w && box.y + box.h <= parent.y + parent.h;
  if (parent ? !inside : !isCopySource) {
    dx = Math.round(area.x + (area.w - box.w) / 2 - box.x);
    dy = Math.round(area.y + (area.h - box.h) / 2 - box.y);
  }
  while (occupied.some((entry) => entry.x === nodes[0].x + dx && entry.y === nodes[0].y + dy)) {
    dx += PASTE_OFFSET;
    dy += PASTE_OFFSET;
  }

  for (const [name, value] of Object.entries(source.tokens)) doc.tokens[name] ??= value;
  if (source.images) doc.images = { ...source.images, ...doc.images };
  for (const node of nodes) {
    node.x += dx - (parent?.x ?? 0);
    node.y += dy - (parent?.y ?? 0);
    if (node.screen?.start) delete node.screen.start;
    insertNode(doc, node, parentId);
  }
  return nodes.map((node) => node.id);
}

function siblingsOfParent(doc: DesignDoc, parentId: string | null): DesignNode[] {
  return parentId ? (findNode(doc.root, parentId)?.children ?? []) : doc.root;
}
