// Find and replace over a design: texts, layer names, colors and font sizes.
// Pure data, no DOM.

import type { DesignDoc, DesignNode } from "./model.ts";
import { findNode, walkNodes } from "./model.ts";
import { instanceAround } from "./instances.ts";

export const FIND_KINDS = ["text", "name", "color", "fontSize"] as const;
export type FindKind = (typeof FIND_KINDS)[number];

export interface FindQuery {
  kind: FindKind;
  find: string;
  matchCase?: boolean;
  wholeWord?: boolean;
  /** Only inside these layers; everywhere when missing. */
  within?: string[];
}

export interface FindMatch {
  /** Layer it was found on; null for a token's value. */
  id: string | null;
  field: "text" | "name" | "fill" | "textColor" | "border" | "fontSize" | "token" | "label";
  /** The whole value, e.g. the text a word was found in. */
  value: string;
  /** Names of the layers around, or the name of the token. */
  path: string;
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function patternOf({ find, matchCase, wholeWord }: FindQuery): RegExp | null {
  if (!find) return null;
  const word = wholeWord ? `(?<![\\p{L}\\p{N}_])${escape(find)}(?![\\p{L}\\p{N}_])` : escape(find);
  return new RegExp(word, matchCase ? "gu" : "giu");
}

/** "#ABC" and "#aabbcc" are one color; tokens stay as they are. */
export function normalColor(value: string): string {
  const color = value.trim();
  const short = color.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  return (short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : color).toLowerCase();
}

const isColor = (value: string): boolean => /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value) || /^@.+/.test(value) || value === "none";

interface Place extends FindMatch {
  set(value: string): void;
}

/** Every value of a kind in the document, with a way to change it. */
function placesOf(doc: DesignDoc, { kind, within }: FindQuery): Place[] {
  const places: Place[] = [];
  const paths = new Map<string, string>();
  const scope = within && new Set(within);
  const inside = new Set<string>();
  const add = (node: DesignNode, field: FindMatch["field"], value: string, set: (value: string) => void): void => {
    places.push({ id: node.id, field, value, path: paths.get(node.id)!, set });
  };
  walkNodes(doc.root, (node, parent) => {
    paths.set(node.id, parent ? `${paths.get(parent.id)!} / ${node.name}` : node.name);
    if (scope && !scope.has(node.id) && !(parent && inside.has(parent.id))) return;
    inside.add(node.id);
    if (kind === "name") add(node, "name", node.name, (value) => (node.name = value));
    if (kind === "text") {
      if (node.type === "text") add(node, "text", node.text, (value) => (node.text = value));
      const element = node.jsonforms;
      if (typeof element?.label === "string") add(node, "label", element.label, (value) => (element.label = value));
    }
    if (kind === "fontSize" && node.type === "text") add(node, "fontSize", String(node.fontSize), (value) => (node.fontSize = Number(value)));
    if (kind === "color") {
      if (node.fill !== "none") add(node, "fill", node.fill, (value) => (node.fill = value));
      if (node.type === "text" || node.type === "icon") add(node, "textColor", node.textColor, (value) => (node.textColor = value));
      const { border } = node;
      if (border) add(node, "border", border.color, (value) => (border.color = value));
    }
  });
  if (kind === "color" && !scope) {
    for (const [name, value] of Object.entries(doc.tokens))
      places.push({ id: null, field: "token", value, path: name, set: (next) => (doc.tokens[name] = next) });
  }
  return places;
}

function matcher(query: FindQuery): ((value: string) => boolean) | null {
  if (query.kind === "color") {
    const wanted = normalColor(query.find);
    return isColor(wanted) ? (value) => normalColor(value) === wanted : null;
  }
  if (query.kind === "fontSize") return query.find.trim() && Number(query.find) > 0 ? (value) => Number(value) === Number(query.find) : null;
  const pattern = patternOf(query);
  if (!pattern) return null;
  return (value) => {
    pattern.lastIndex = 0;
    return pattern.test(value);
  };
}

export function findMatches(doc: DesignDoc, query: FindQuery): FindMatch[] {
  const matches = matcher(query);
  if (!matches) return [];
  return placesOf(doc, query)
    .filter((place) => matches(place.value))
    .map(({ set: _set, ...match }) => match);
}

/** Why a value cannot replace matches, or null when it can. */
export function replaceObstacle(kind: FindKind, value: string): string | null {
  if (kind === "color") return isColor(normalColor(value)) ? null : "Enter a color like #4f6bf0, a token like @accent, or none";
  if (kind === "fontSize") return Number(value) > 0 ? null : "Enter a font size";
  return kind === "name" && !value.trim() ? "A layer needs a name" : null;
}

/** Replaces all matches, or only one; returns how many values changed. */
export function replaceMatches(doc: DesignDoc, query: FindQuery, replacement: string, only?: FindMatch): number {
  const matches = matcher(query);
  if (!matches || replaceObstacle(query.kind, replacement)) return 0;
  const pattern = query.kind === "text" || query.kind === "name" ? patternOf(query) : null;
  const wanted = query.kind === "color" ? normalColor(replacement) : replacement.trim();
  let count = 0;
  for (const place of placesOf(doc, query)) {
    if (!matches(place.value) || (only && (only.id !== place.id || only.field !== place.field || only.path !== place.path))) continue;
    // A token that is defined as itself would have no color.
    if (place.field === "token" && wanted === `@${place.path}`) continue;
    if (pattern) pattern.lastIndex = 0;
    const next = pattern ? place.value.replace(pattern, () => replacement) : wanted;
    if (next === place.value) continue;
    place.set(next);
    count += 1;
  }
  return count;
}

export function freeTokenName(doc: DesignDoc, wanted: string): string {
  const base =
    wanted
      .trim()
      .replace(/^@/, "")
      .replace(/[^\p{L}\p{N}._-]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "color";
  let name = base;
  for (let count = 2; doc.tokens[name] !== undefined; count += 1) name = `${base}-${count}`;
  return name;
}

/** Turns a color into a token and uses it wherever the color was; returns the token's name. */
export function colorToToken(doc: DesignDoc, color: string, wantedName: string): { name: string; count: number } {
  const name = freeTokenName(doc, wantedName);
  const count = replaceMatches(doc, { kind: "color", find: color }, `@${name}`);
  doc.tokens[name] = normalColor(color);
  return { name, count };
}

/** Whether a match sits in a copy of a component, where a changed name does not last. */
export const isInCopy = (doc: DesignDoc, match: FindMatch): boolean => {
  if (match.id === null || match.field !== "name") return false;
  const copy = instanceAround(doc, match.id);
  return copy !== null && copy.id !== match.id && findNode(copy.children, match.id) !== null;
};
