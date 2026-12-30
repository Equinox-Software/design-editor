// What differs between two versions of a design, screen by screen and layer by
// layer. Ids are not stored in files, so layers are matched by what they are:
// identical ones first, then by type and name. Pure data, no DOM.

import { textOfNode, type DesignDoc, type DesignNode, type UnknownLine } from "../design/model.ts";
import { screenIdOf, screenStateOf } from "../flow/screens.ts";

export type ChangeKind = "added" | "removed" | "changed";

export interface LayerChange {
  kind: ChangeKind;
  before: DesignNode | null;
  after: DesignNode | null;
  /** Names of the layers around it and its own, below the screen. */
  path: string;
  /** What changed, readable: `text "Save" → "Send"`. */
  details: string[];
}

export interface ScreenChange {
  kind: ChangeKind | "same";
  name: string;
  before: DesignNode | null;
  after: DesignNode | null;
  layers: LayerChange[];
}

export interface TokenChange {
  name: string;
  before: string | null;
  after: string | null;
}

export interface Comparison {
  screens: ScreenChange[];
  tokens: TokenChange[];
}

type Pair = [before: DesignNode, after: DesignNode];

const unknownTexts = ({ unknown = [] }: DesignNode): string => unknown.map(({ text }) => text).join("\n");

/** Ids differ between two readings of one file and lines move, so neither is a difference. */
const signature = (node: DesignNode): string =>
  JSON.stringify(node, (key, value: unknown) => {
    if (key === "id" || key === "part") return undefined;
    return key === "unknown" && Array.isArray(value) ? (value as UnknownLine[]).map(({ text }) => text) : value;
  });

const contentOf = ({ x: _x, y: _y, ...node }: DesignNode): string => signature(node as DesignNode);

interface Matching {
  pairs: Pair[];
  removed: DesignNode[];
  added: DesignNode[];
}

function matchBy(matching: Matching, keyOf: (node: DesignNode) => string | null): void {
  const waiting = new Map<string, DesignNode[]>();
  for (const node of matching.removed) {
    const key = keyOf(node);
    if (key !== null) waiting.set(key, [...(waiting.get(key) ?? []), node]);
  }
  const matched = new Set<DesignNode>();
  matching.added = matching.added.filter((node) => {
    const key = keyOf(node);
    const other = key === null ? undefined : waiting.get(key)?.shift();
    if (!other) return true;
    matched.add(other);
    matching.pairs.push([other, node]);
    return false;
  });
  matching.removed = matching.removed.filter((node) => !matched.has(node));
}

/** Which layers of two lists of siblings are the same layer. */
export function matchLayers(before: DesignNode[], after: DesignNode[]): Matching {
  const matching: Matching = { pairs: [], removed: before, added: after };
  matchBy(matching, signature);
  matchBy(matching, contentOf);
  matchBy(matching, (node) => `${node.type}|${node.name}|${textOfNode(node)}`);
  matchBy(matching, (node) => `${node.type}|${node.name}`);
  matchBy(matching, (node) => `${node.type}|${node.x},${node.y}`);
  return matching;
}

function matchScreens(before: DesignNode[], after: DesignNode[]): Matching {
  const matching: Matching = { pairs: [], removed: before, added: after };
  const nameOf = (node: DesignNode): string => (node.type === "frame" ? `${screenIdOf(node)}|${screenStateOf(node)}` : `${node.type}|${node.name}`);
  matchBy(matching, (node) => (node.source ? `${node.source}|${screenStateOf(node)}` : null));
  matchBy(matching, nameOf);
  return matching;
}

const quote = (text: string): string => `"${text.length > 40 ? `${text.slice(0, 39)}…` : text}"`;

const LABELS: Array<[keyof DesignNode, string]> = [
  ["fill", "fill"],
  ["textColor", "text color"],
  ["radius", "radius"],
  ["opacity", "opacity"],
  ["fontSize", "font size"],
  ["fontWeight", "font weight"],
  ["align", "alignment"],
  ["fontFamily", "font"],
  ["lineHeight", "line height"],
  ["letterSpacing", "letter spacing"],
  ["image", "picture"],
  ["master", "component"],
  ["instance", "copy of"],
];
const OTHERS: Array<[keyof DesignNode, string]> = [
  ["border", "border"],
  ["stack", "stack"],
  ["jsonforms", "form element"],
  ["formSchema", "form schema"],
  ["icon", "icon"],
  ["link", "link"],
  ["screen", "screen settings"],
  ["resize", "resizing"],
  ["hideOn", "hidden on"],
  ["component", "component type"],
  ["sizing", "sizing"],
  ["minW", "minimum width"],
  ["maxW", "maximum width"],
  ["minH", "minimum height"],
  ["maxH", "maximum height"],
  ["clip", "clipping"],
  ["runs", "rich text"],
  ["imageFit", "image fit"],
  ["imageFocus", "image focus"],
  ["imageCrop", "image crop"],
  ["properties", "component properties"],
  ["props", "component values"],
  ["slot", "slot"],
  ["task", "task"],
  ["tracks", "requirements"],
];

function differences(before: DesignNode, after: DesignNode, isScreen: boolean): string[] {
  const details: string[] = [];
  if (before.name !== after.name) details.push(`name ${quote(before.name)} → ${quote(after.name)}`);
  if (textOfNode(before) !== textOfNode(after)) details.push(`text ${quote(textOfNode(before))} → ${quote(textOfNode(after))}`);
  if (before.visible !== after.visible) details.push(after.visible ? "shown" : "hidden");
  if (before.w !== after.w || before.h !== after.h) details.push(`size ${before.w} × ${before.h} → ${after.w} × ${after.h}`);
  if (!isScreen && (before.x !== after.x || before.y !== after.y)) details.push(`position ${before.x}, ${before.y} → ${after.x}, ${after.y}`);
  for (const [key, label] of LABELS)
    if (before[key] !== after[key]) details.push(`${label} ${String(before[key] ?? "none")} → ${String(after[key] ?? "none")}`);
  for (const [key, label] of OTHERS) if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) details.push(`${label} changed`);
  if (unknownTexts(before) !== unknownTexts(after)) details.push("unknown lines changed");
  return details;
}

function compareLayers(before: DesignNode, after: DesignNode, path: string, found: LayerChange[]): void {
  if (signature(before) === signature(after)) return;
  const { pairs, removed, added } = matchLayers(before.children, after.children);
  const pathOf = (node: DesignNode): string => (path ? `${path} / ${node.name}` : node.name);
  const partners = new Map(pairs.map(([from, to]) => [to, from]));
  for (const node of removed) found.push({ kind: "removed", before: node, after: null, path: pathOf(node), details: [] });
  for (const node of after.children) {
    const partner = partners.get(node);
    if (!partner) {
      if (added.includes(node)) found.push({ kind: "added", before: null, after: node, path: pathOf(node), details: [] });
      continue;
    }
    const details = differences(partner, node, false);
    if (details.length > 0) found.push({ kind: "changed", before: partner, after: node, path: pathOf(node), details });
    compareLayers(partner, node, pathOf(node), found);
  }
  const order = pairs.map(([from, to]) => [before.children.indexOf(from), after.children.indexOf(to)]).sort((a, b) => a[1] - b[1]);
  if (order.some(([from], index) => index > 0 && from < order[index - 1][0])) {
    found.push({ kind: "changed", before, after, path: path || after.name, details: ["order of its layers"] });
  }
}

/** What is different between two layers that show the same thing, such as two states of a screen. */
export function layerChanges(before: DesignNode, after: DesignNode): LayerChange[] {
  const found: LayerChange[] = [];
  compareLayers(before, after, "", found);
  return found;
}

const screenName = (node: DesignNode): string => {
  const state = node.type === "frame" ? screenStateOf(node) : "default";
  return state === "default" ? node.name : `${node.name} · ${state}`;
};

export function compareDesigns(before: DesignDoc, after: DesignDoc): Comparison {
  const { pairs, removed } = matchScreens(before.root, after.root);
  const partners = new Map(pairs.map(([from, to]) => [to, from]));
  const screens = after.root.map((node): ScreenChange => {
    const partner = partners.get(node);
    if (!partner) return { kind: "added", name: screenName(node), before: null, after: node, layers: [] };
    const layers: LayerChange[] = [];
    const own = differences(partner, node, true);
    if (own.length > 0) layers.push({ kind: "changed", before: partner, after: node, path: node.name, details: own });
    compareLayers(partner, node, "", layers);
    return { kind: layers.length > 0 ? "changed" : "same", name: screenName(node), before: partner, after: node, layers };
  });
  for (const node of removed) screens.push({ kind: "removed", name: screenName(node), before: node, after: null, layers: [] });
  const names = [...new Set([...Object.keys(before.tokens), ...Object.keys(after.tokens)])].sort();
  const tokens = names
    .map((name) => ({ name, before: before.tokens[name] ?? null, after: after.tokens[name] ?? null }))
    .filter((token) => token.before !== token.after);
  return { screens, tokens };
}
