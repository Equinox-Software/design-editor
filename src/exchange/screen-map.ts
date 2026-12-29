// The map of the screens: a card with a picture for each, and lines that say what
// leads where. A small version shows where a single screen sits on it.

import type { DesignDoc } from "../core/model.ts";
import { DEFAULT_STATE, type FlowReport } from "../core/flow.ts";
import { escapeXml, estimateTextWidth, wrapText, type TextWidth } from "./export-image.ts";
import { layoutGraph, type GraphLink, type GraphNode } from "./graph-layout.ts";

export interface MapScreen {
  id: string;
  /** Names of its states, unless it only has the usual one. */
  states: string[];
  isStart: boolean;
  /** `missing` is linked but not drawn, `rest` stands for screens that are left out. */
  kind: "screen" | "missing" | "rest";
  frame: { id: string; w: number; h: number } | null;
}

export interface MapWay {
  text: string;
  when: string;
  nodeId: string;
}

export interface MapLink {
  from: string;
  to: string;
  ways: MapWay[];
}

export interface ScreenMap {
  screens: MapScreen[];
  links: MapLink[];
}

/** Where a screen is on the picture, to click it. */
export interface MapArea {
  screen: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Right end of the line its page number goes on. */
  page: { x: number; y: number };
}

export interface MapPicture {
  svg: string;
  w: number;
  h: number;
  areas: MapArea[];
}

/**
 * `tall` and `wide` cards have a picture on top or on the left and lines say what
 * they stand for; `small` ones are only names.
 */
export type MapCards = "tall" | "wide" | "small";

export interface MapOptions {
  cards: MapCards;
  direction: "LR" | "TD";
  /** The screen to point out, with the lines from and to it. */
  current?: string;
  /** An address or the markup of an SVG for a frame. */
  pictureOf?: (frameId: string) => string | null;
  textWidth?: TextWidth;
  /** Leaves room for a page number beside each name. */
  hasPages?: boolean;
}

/** The start comes first; ways that stay on a screen are not part of the map. */
export function screenMapOf(flow: FlowReport, doc: DesignDoc): ScreenMap {
  const frames = new Map(doc.root.map((frame) => [frame.id, frame]));
  const screens = flow.screens.map((screen): MapScreen => {
    const frame = screen.frames.map((id) => frames.get(id)!).find((entry) => entry.visible);
    const states = screen.states.map((state) => state.name);
    return { id: screen.id, states: states.length > 1 || states[0] !== DEFAULT_STATE ? states : [], isStart: flow.start === screen.id, kind: "screen", frame: frame ? { id: frame.id, w: frame.w, h: frame.h } : null };
  });
  const known = new Set(screens.map((screen) => screen.id));
  const links = new Map<string, MapLink>();
  for (const edge of flow.edges) {
    if (edge.from === edge.to) continue;
    if (!known.has(edge.to)) {
      known.add(edge.to);
      screens.push({ id: edge.to, states: [], isStart: false, kind: "missing", frame: null });
    }
    const key = JSON.stringify([edge.from, edge.to]);
    const link = links.get(key) ?? { from: edge.from, to: edge.to, ways: [] };
    links.set(key, link);
    const text = `${edge.path.length > 1 ? edge.nodeName : "On its own"}${edge.toState ? ` → ${edge.toState}` : ""}`;
    if (!link.ways.some((way) => way.text === text && way.when === (edge.when ?? ""))) link.ways.push({ text, when: edge.when ?? "", nodeId: edge.nodeId });
  }
  return { screens: screens.sort((a, b) => Number(b.isStart) - Number(a.isStart)), links: [...links.values()] };
}

/** Only a screen and the ones beside it; `most` on each side, the others counted. */
export function mapAround({ screens, links }: ScreenMap, id: string, most = 5): ScreenMap {
  const byId = new Map(screens.map((screen) => [screen.id, screen]));
  const side = (near: string[], rest: string): { shown: string[]; left: MapScreen[] } => {
    if (near.length <= most) return { shown: near, left: [] };
    const shown = near.slice(0, most - 1);
    return { shown, left: [{ id: rest, states: [], isStart: false, kind: "rest", frame: null }] };
  };
  const from = links.filter((link) => link.to === id).map((link) => link.from);
  const to = links.filter((link) => link.from === id && !from.includes(link.to)).map((link) => link.to);
  const before = side(from, `${from.length - most + 1} more`);
  const after = side(to, `${to.length - most + 1} others`);
  const kept = new Set([...before.shown, id, ...after.shown]);
  return {
    screens: [...before.shown.map((name) => byId.get(name)!), ...before.left, byId.get(id)!, ...after.shown.map((name) => byId.get(name)!), ...after.left],
    links: [
      ...links.filter((link) => (link.to === id && kept.has(link.from)) || (link.from === id && kept.has(link.to))),
      ...before.left.map((screen) => ({ from: screen.id, to: id, ways: [] })),
      ...after.left.map((screen) => ({ from: id, to: screen.id, ways: [] })),
    ],
  };
}

interface Card extends GraphNode {
  screen: MapScreen;
  name: string[];
  /** Where the line of its name is. */
  baseline: number;
}

interface Line {
  text: string;
  nodeId: string;
  isCondition: boolean;
}

interface Way extends GraphLink {
  lines: Line[];
}

const PAD = 14;
const NAME = 12;
const SMALL = 10.5;
const PAGE_ROOM = 30;
const LABEL_WIDTH = 140;
const MOST_WAYS = 4;

const fmt = (value: number): string => String(Math.round(value * 10) / 10);

function shorten(text: string, maxWidth: number, size: number, weight: number, textWidth: TextWidth): string {
  if (textWidth(text, size, weight) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && textWidth(`${cut}…`, size, weight) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Phones get a picture that is higher than wide, all others the opposite. */
function pictureSize(screens: MapScreen[], cards: MapCards): { w: number; h: number } {
  const ratios = screens.flatMap(({ frame }) => (frame ? [frame.w / frame.h] : [])).sort((a, b) => a - b);
  const isPhone = (ratios[Math.floor(ratios.length / 2)] ?? 1) < 0.9;
  if (cards === "tall") return isPhone ? { w: 116, h: 150 } : { w: 168, h: 105 };
  return isPhone ? { w: 58, h: 82 } : { w: 104, h: 66 };
}

let pictures = 0;

/** Puts a drawn SVG or an image into a box, its top left first. */
function pictureIn(source: string, { x, y, w, h }: { x: number; y: number; w: number; h: number }): string {
  const place = `x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" preserveAspectRatio="xMidYMin slice"`;
  const drawn = /^\s*<svg\b([^>]*)>([^]*)<\/svg>\s*$/.exec(source);
  if (!drawn) return `<image ${place} href="${escapeXml(source)}"/>`;
  const prefix = `map-${++pictures}-`;
  const box = /viewBox="[^"]*"/.exec(drawn[1])?.[0] ?? "";
  const font = /font-family='[^']*'/.exec(drawn[1])?.[0] ?? "";
  const body = drawn[2].replace(/ id="([^"]+)"/g, ` id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`).replace(/href="#([^"]+)"/g, `href="#${prefix}$1"`);
  return `<svg ${place} ${box} ${font}>${body}</svg>`;
}

function linesOf(ways: MapWay[], textWidth: TextWidth): Line[] {
  const wrap = (text: string): string[] => wrapText(text, LABEL_WIDTH, SMALL, 500, textWidth);
  const lines = ways.slice(0, ways.length > MOST_WAYS ? MOST_WAYS - 1 : MOST_WAYS).flatMap(({ text, when, nodeId }) => [
    ...wrap(text).map((line) => ({ text: line, nodeId, isCondition: false })),
    ...(when ? wrap(`when ${when}`).map((line) => ({ text: line, nodeId, isCondition: true })) : []),
  ]);
  if (ways.length > MOST_WAYS) lines.push({ text: `and ${ways.length - MOST_WAYS + 1} more`, nodeId: ways[MOST_WAYS - 1].nodeId, isCondition: false });
  return lines;
}

export function drawScreenMap(map: ScreenMap, { cards, direction, current, pictureOf, textWidth = estimateTextWidth, hasPages }: MapOptions): MapPicture {
  const isSmall = cards === "small";
  const picture = pictureSize(map.screens, cards);
  const hasStates = !isSmall && map.screens.some((screen) => screen.states.length > 0);
  const pageRoom = hasPages ? PAGE_ROOM : 0;
  const numberOf = new Map(map.screens.map((screen, index) => [screen.id, index]));

  const nodes = map.screens.map((screen): Card => {
    const place = { id: screen.id, x: 0, y: 0, baseline: 0, screen };
    if (isSmall || screen.kind !== "screen") {
      const name = shorten(screen.id, 150, NAME, 600, textWidth);
      return { ...place, name: [name], w: Math.max(56, textWidth(name, NAME, 600) + 24 + (screen.kind === "screen" ? pageRoom : 0)), h: 30 };
    }
    if (cards === "tall") return { ...place, name: [shorten(screen.id, picture.w - 20 - pageRoom, NAME, 600, textWidth)], w: picture.w, h: picture.h + (hasStates ? 44 : 30) };
    const name = wrapText(screen.id, 104, NAME, 600, textWidth);
    return { ...place, name: name.length > 2 ? [name[0], shorten(name.slice(1).join(" "), 104, NAME, 600, textWidth)] : name, w: picture.w + 126, h: picture.h };
  });

  const linked = new Set(map.links.flatMap(({ from, to }) => [from, to]));
  const joined = nodes.filter((node) => linked.has(node.id));
  const alone = nodes.filter((node) => !linked.has(node.id));
  const ways = map.links.map(({ from, to, ways: all }): Way => {
    const lines = isSmall ? [] : linesOf(all, textWidth);
    const label = lines.length > 0 ? { w: Math.max(...lines.map((line) => textWidth(line.text, SMALL, 500))) + 16, h: lines.length * 14 + 6 } : null;
    return { from, to, lines, label };
  });
  const drawn = joined.length > 0 ? layoutGraph(joined, ways, direction) : { width: 0, height: 0, links: [] };

  // Screens nothing leads to or from go in rows below, as wide as the rest of the map.
  let { width, height } = drawn;
  const parts: string[] = [];
  if (alone.length > 0) {
    const across = Math.max(width, Math.min(alone.length, Math.ceil(Math.sqrt(alone.length * 2))) * (alone[0].w + 20) + PAD * 2);
    let x = PAD;
    let y = height + PAD;
    if (joined.length > 0) {
      parts.push(`<text class="map-note" x="${PAD}" y="${fmt(y + 8)}">Not linked</text>`);
      y += 26;
    }
    let row = 0;
    for (const node of alone) {
      if (x > PAD && x + node.w > across - PAD) {
        x = PAD;
        y += row + 24;
        row = 0;
      }
      Object.assign(node, { x, y });
      x += node.w + 20;
      row = Math.max(row, node.h);
      width = Math.max(width, x - 20 + PAD);
    }
    height = y + row + PAD;
  }

  const isNear = ({ from, to }: { from: string; to: string }): boolean => from === current || to === current;
  const near = new Set(ways.filter(isNear).flatMap(({ from, to }) => [from, to]));
  const tone = (isClose: boolean): string => (current === undefined ? "" : isClose ? " near" : " far");
  const mark = `map-arrow-${++pictures}`;
  const arrow = (id: string, name: string): string => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="${name}" d="M 1 1 L 9 5 L 1 9 z"/></marker>`;
  const defs = [arrow(mark, "map-arrow"), arrow(`${mark}-near`, "map-arrow near")];

  for (const { link, path } of [...drawn.links].sort((a, b) => Number(isNear(a.link)) - Number(isNear(b.link)))) {
    parts.push(`<path class="map-line${tone(isNear(link))}" data-from="${numberOf.get(link.from)}" data-to="${numberOf.get(link.to)}" d="${path}" marker-end="url(#${mark}${current !== undefined && isNear(link) ? "-near" : ""})"/>`);
  }
  for (const { link, label } of drawn.links) {
    if (!label) continue;
    const { w, h } = link.label!;
    const top = label.y - ((link.lines.length - 1) * 14) / 2;
    const text = link.lines.map((line, index) => `<text class="${line.isCondition ? "map-when" : "map-way"}" data-node="${escapeXml(line.nodeId)}" x="${fmt(label.x)}" y="${fmt(top + index * 14 + SMALL * 0.36)}" text-anchor="middle">${escapeXml(line.text)}</text>`);
    parts.push(`<g class="map-label${tone(isNear(link))}" data-from="${numberOf.get(link.from)}" data-to="${numberOf.get(link.to)}"><rect x="${fmt(label.x - w / 2)}" y="${fmt(label.y - h / 2)}" width="${fmt(w)}" height="${fmt(h)}" rx="7"/>${text.join("")}</g>`);
  }
  for (const node of nodes) {
    const { screen, x, y, w, h } = node;
    const classes = ["map-card", `map-${screen.kind}`, screen.id === current ? "current" : tone(near.has(screen.id)).trim(), screen.isStart ? "start" : ""].filter(Boolean).join(" ");
    const isPlain = isSmall || screen.kind !== "screen";
    const radius = isPlain ? 9 : 11;
    const inside: string[] = [`<rect class="map-box" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${radius}"/>`];
    const write = (text: string, name: string, tx: number, ty: number): void => void inside.push(`<text class="${name}" x="${fmt(tx)}" y="${fmt(ty)}">${escapeXml(text)}</text>`);
    if (isPlain) {
      node.baseline = y + h / 2 + NAME * 0.36;
      write(node.name[0], "map-name", x + 12, node.baseline);
    } else {
      const clip = `map-clip-${++pictures}`;
      defs.push(`<clipPath id="${clip}"><rect x="${fmt(x + 0.5)}" y="${fmt(y + 0.5)}" width="${fmt(w - 1)}" height="${fmt(h - 1)}" rx="${radius - 0.5}"/></clipPath>`);
      const source = screen.frame && pictureOf?.(screen.frame.id);
      const area = { x, y, ...picture };
      const isTall = cards === "tall";
      inside.push(
        `<g clip-path="url(#${clip})"><rect class="map-blank" x="${fmt(x)}" y="${fmt(y)}" width="${picture.w}" height="${picture.h}"/>${source ? pictureIn(source, area) : ""}</g>`,
        isTall ? `<path class="map-edge" d="M ${fmt(x)} ${fmt(y + picture.h)} h ${picture.w}"/>` : `<path class="map-edge" d="M ${fmt(x + picture.w)} ${fmt(y)} v ${picture.h}"/>`,
      );
      const left = isTall ? x + 10 : x + picture.w + 10;
      const states = screen.states.length > 0 ? shorten(screen.states.join(" · "), isTall ? w - 20 : 106, SMALL, 400, textWidth) : "";
      let line = isTall ? y + picture.h + 19 : y + h / 2 + NAME * 0.36 - ((node.name.length - 1) * 15 + (states ? 15 : 0)) / 2;
      node.baseline = isTall ? line : y + h - 9;
      for (const text of node.name) {
        write(text, "map-name", left, line);
        line += 15;
      }
      if (states) write(states, "map-states", left, line);
    }
    if (screen.isStart) {
      const badge = textWidth("Start", 9.5, 600) + 12;
      const left = x + (cards === "wide" ? picture.w + 9 : 8);
      const middle = y - (isPlain ? 5 : 0);
      inside.push(`<rect class="map-badge" x="${fmt(left)}" y="${fmt(middle - 8)}" width="${fmt(badge)}" height="16" rx="8"/><text class="map-badge-text" x="${fmt(left + badge / 2)}" y="${fmt(middle + 3.4)}" text-anchor="middle">Start</text>`);
    }
    parts.push(`<g class="${classes}" data-screen="${numberOf.get(screen.id)}"><title>${escapeXml(screen.id)}</title>${inside.join("")}</g>`);
  }

  const w = Math.max(1, Math.ceil(width));
  const h = Math.max(1, Math.ceil(height));
  return {
    svg: `<svg class="screen-map" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs.join("")}</defs>${parts.join("")}</svg>`,
    w,
    h,
    areas: nodes.filter((node) => node.screen.kind === "screen").map(({ id, x, y, baseline, w: width, h: height }) => ({ screen: id, x, y, w: width, h: height, page: { x: x + width - 9, y: baseline } })),
  };
}

/** Smaller than this, names cannot be read any more. */
const READABLE = 0.62;
/** Pictures are worth smaller names. */
const LEAST_PICTURE = 0.5;

const scaleOf = ({ w, h }: MapPicture, room: { w: number; h: number }): number => Math.min(1, room.w / w, room.h / h);

/** Where a screen sits: on the whole map when that fits, else among the screens beside it. Null when nothing is linked with it. */
export function placeOnMap(map: ScreenMap, id: string, room: { w: number; h: number }, options: Pick<MapOptions, "textWidth" | "hasPages"> = {}): MapPicture | null {
  if (!map.links.some(({ from, to }) => from === id || to === id)) return null;
  const linked = new Set(map.links.flatMap(({ from, to }) => [from, to]));
  const draw = (shown: ScreenMap): MapPicture => drawScreenMap(shown, { ...options, cards: "small", direction: "LR", current: id });
  const whole = draw({ screens: map.screens.filter((screen) => linked.has(screen.id)), links: map.links });
  return scaleOf(whole, room) >= READABLE ? whole : draw(mapAround(map, id));
}

/** The whole map in the form that stays largest in a room. */
export function fitScreenMap(map: ScreenMap, room: { w: number; h: number }, options: Omit<MapOptions, "cards" | "direction" | "current">): MapPicture {
  const forms: Array<Pick<MapOptions, "cards" | "direction">> = [
    { cards: "tall", direction: "LR" },
    { cards: "wide", direction: "TD" },
    { cards: "tall", direction: "TD" },
    { cards: "small", direction: "TD" },
  ];
  const drawn = forms.map((form) => drawScreenMap(map, { ...options, ...form }));
  const largest = (some: MapPicture[]): MapPicture => some.reduce((best, picture) => (scaleOf(picture, room) > scaleOf(best, room) + 0.05 ? picture : best));
  const names = drawn.pop()!;
  const withPictures = largest(drawn);
  return scaleOf(withPictures, room) >= LEAST_PICTURE ? withPictures : largest([withPictures, names]);
}
