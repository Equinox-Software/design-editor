// Takes screens and single layers of another version into the open design.

import type { DesignNode, DesignDoc } from "../design/model.ts";
import { matchLayers, type LayerChange } from "./compare.ts";
import { cloneNode, walkNodes, findParent, findNode, removeNode } from "../design/tree.ts";

function keepIds(old: DesignNode, fresh: DesignNode): void {
  fresh.id = old.id;
  for (const [from, to] of matchLayers(old.children, fresh.children).pairs) keepIds(from, to);
}

function freeImageName(images: Record<string, string>, name: string, url: string): string {
  let free = name;
  for (let count = 2; images[free] !== undefined && images[free] !== url; count += 1) free = `${name}-${count}`;
  return free;
}

function takeToken(doc: DesignDoc, from: DesignDoc, color: string): void {
  const name = color.startsWith("@") ? color.slice(1) : null;
  if (name === null || doc.tokens[name] !== undefined || from.tokens[name] === undefined) return;
  doc.tokens[name] = from.tokens[name];
  takeToken(doc, from, from.tokens[name]);
}

/** Brings along the colors and pictures a layer of another version needs. */
function adopt(doc: DesignDoc, from: DesignDoc, root: DesignNode): void {
  walkNodes([root], (node) => {
    delete node.part;
    for (const color of [node.fill, node.textColor, node.border?.color ?? ""]) takeToken(doc, from, color);
    const url = node.image === undefined ? undefined : from.images?.[node.image];
    if (node.image === undefined || url === undefined) return;
    doc.images ??= {};
    node.image = freeImageName(doc.images, node.image, url);
    doc.images[node.image] = url;
  });
}

/**
 * Puts a screen of another version into a design: in place of `current`, or as
 * a new one. The colors, pictures and texts it needs come along; a color
 * token the design defines itself keeps its value.
 */
export function takeScreen(doc: DesignDoc, current: DesignNode | null, from: DesignDoc, wanted: DesignNode): DesignNode {
  const screen = cloneNode(wanted);
  if (current) {
    keepIds(current, screen);
    screen.x = current.x;
    screen.y = current.y;
  }
  adopt(doc, from, screen);
  if (from.jsonforms?.messages) (doc.jsonforms ??= {}).messages = { ...from.jsonforms.messages, ...doc.jsonforms?.messages };
  const index = current ? doc.root.findIndex((node) => node.id === current.id) : -1;
  if (index >= 0) doc.root[index] = screen;
  else doc.root.push(screen);
  return screen;
}

/** Follows names down the tree, as far as there are layers with these names. */
function descend(from: DesignNode, names: string[]): DesignNode {
  let node = from;
  for (const name of names) {
    const next = node.children.find((child) => child.name === name);
    if (!next) return node;
    node = next;
  }
  return node;
}

/** Where a new layer goes: beside the sibling closest to it that both versions have. */
function insertIndex(fromDoc: DesignDoc, wanted: DesignNode, target: DesignNode): number {
  const siblings = findParent(fromDoc.root, wanted.id)?.children ?? [];
  const at = siblings.indexOf(wanted);
  const placeOf = (sibling: DesignNode): number => target.children.findIndex(({ name, type }) => name === sibling.name && type === sibling.type);
  for (const sibling of siblings.slice(0, Math.max(at, 0)).reverse()) {
    const place = placeOf(sibling);
    if (place >= 0) return place + 1;
  }
  for (const sibling of siblings.slice(at + 1)) {
    const place = placeOf(sibling);
    if (place >= 0) return place;
  }
  return target.children.length;
}

/**
 * Takes one layer change from `fromDoc` (the `side` of a comparison) into the
 * open design: replaces a changed layer in place, removes one the other side
 * lacks, or inserts an added one next to its matching siblings.
 */
export function applyLayerChange(doc: DesignDoc, screen: DesignNode | null, change: LayerChange, fromDoc: DesignDoc, side: "before" | "after"): boolean {
  const target = screen ? doc.root.find((node) => node.id === screen.id) : doc.root[0];
  const names = change.path.split(" / ");
  const wanted = change[side];
  const known = change[side === "after" ? "before" : "after"];
  if (!known) {
    if (!wanted || !target) return false;
    const parent = descend(target, names.slice(0, -1));
    const copy = cloneNode(wanted);
    adopt(doc, fromDoc, copy);
    parent.children.splice(insertIndex(fromDoc, wanted, parent), 0, copy);
    return true;
  }
  const current = findNode(doc.root, known.id) ?? (target ? descend(target, names) : null);
  if (!current) return false;
  if (!wanted) return removeNode(doc, current.id) !== null;
  replaceLayer(doc, current, fromDoc, wanted);
  return true;
}

function replaceLayer(doc: DesignDoc, current: DesignNode, fromDoc: DesignDoc, wanted: DesignNode): void {
  const parent = findParent(doc.root, current.id);
  const copy = cloneNode(wanted);
  keepIds(current, copy);
  adopt(doc, fromDoc, copy);
  if (!parent) {
    copy.x = current.x;
    copy.y = current.y;
  }
  const siblings = parent?.children ?? doc.root;
  siblings[siblings.indexOf(current)] = copy;
}

/** Puts a screen where nothing is yet: right of everything else. */
export function placeBeside(doc: DesignDoc, screens: DesignNode[]): void {
  const added = new Set(screens);
  const others = doc.root.filter((node) => !added.has(node));
  if (others.length === 0 || screens.length === 0) return;
  const right = Math.max(...others.map((node) => node.x + node.w));
  const top = Math.min(...others.map((node) => node.y));
  const dx = right + 80 - Math.min(...screens.map((node) => node.x));
  const dy = top - Math.min(...screens.map((node) => node.y));
  for (const screen of screens) {
    screen.x += dx;
    screen.y += dy;
  }
}
