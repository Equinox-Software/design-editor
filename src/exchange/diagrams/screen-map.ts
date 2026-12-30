// The map of the screens: a card for each, and lines that say what leads where. A
// small version shows where a single screen sits on it. `drawGraph` draws other
// charts of the same screens too.

import type { DesignDoc } from "../../core/design/model.ts";
import { escapeXml, estimateTextWidth, wrapText, type TextWidth } from "../image/export-image.ts";
import { layoutGraph, type DrawnLink, type GraphLink, type GraphNode } from "./graph-layout.ts";
import { DEFAULT_STATE } from "../../core/flow/screens.ts";
import type { FlowReport } from "../../core/flow/flow-report.ts";

export interface MapScreen {
  id: string;
  /** Names of its states, unless it only has the usual one. */
  states: string[];
  isStart: boolean;
  /** `missing` is linked but not drawn, `rest` stands for screens that are left out. */
  kind: "screen" | "missing" | "rest";
  frameId: string | null;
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

/** `full` cards name the states and lines say what they stand for; `small` ones are only names. */
export type MapCards = "full" | "small";

export interface MapOptions {
  cards: MapCards;
  direction: "LR" | "TD";
  /** The screen to point out, with the lines from and to it. */
  current?: string;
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
    return {
      id: screen.id,
      states: states.length > 1 || states[0] !== DEFAULT_STATE ? states : [],
      isStart: flow.start === screen.id,
      kind: "screen",
      frameId: frame?.id ?? null,
    };
  });
  const known = new Set(screens.map((screen) => screen.id));
  const links = new Map<string, MapLink>();
  for (const edge of flow.edges) {
    if (edge.from === edge.to) continue;
    if (!known.has(edge.to)) {
      known.add(edge.to);
      screens.push({ id: edge.to, states: [], isStart: false, kind: "missing", frameId: null });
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
    return { shown, left: [{ id: rest, states: [], isStart: false, kind: "rest", frameId: null }] };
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

interface Line {
  text: string;
  nodeId: string;
  isCondition: boolean;
}

/** A line of a chart between things that belong to two screens, by their number on the map. */
export interface ChartLink extends GraphLink {
  screens: { from: number; to: number };
  lines: Line[];
}

const PAD = 14;
const NAME = 12.5;
const SMALL = 10.5;
const PAGE_ROOM = 30;
const LABEL_WIDTH = 140;
const MOST_WAYS = 4;

export const fmt = (value: number): string => String(Math.round(value * 10) / 10);

export function shorten(text: string, maxWidth: number, size: number, weight: number, textWidth: TextWidth): string {
  if (textWidth(text, size, weight) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && textWidth(`${cut}…`, size, weight) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

let markers = 0;

/** What a line says, broken to fit, with the room it takes. */
export function linkLabel(ways: MapWay[], textWidth: TextWidth): Pick<ChartLink, "lines" | "label"> {
  const wrap = (text: string): string[] => wrapText(text, LABEL_WIDTH, SMALL, 500, textWidth);
  const lines = ways
    .slice(0, ways.length > MOST_WAYS ? MOST_WAYS - 1 : MOST_WAYS)
    .flatMap(({ text, when, nodeId }) => [
      ...wrap(text).map((line) => ({ text: line, nodeId, isCondition: false })),
      ...(when ? wrap(`when ${when}`).map((line) => ({ text: line, nodeId, isCondition: true })) : []),
    ]);
  if (ways.length > MOST_WAYS) lines.push({ text: `and ${ways.length - MOST_WAYS + 1} more`, nodeId: ways[MOST_WAYS - 1].nodeId, isCondition: false });
  return { lines, label: lines.length > 0 ? { w: Math.max(...lines.map((line) => textWidth(line.text, SMALL, 500))) + 18, h: lines.length * 14 + 8 } : null };
}

export interface ChartOptions<N extends GraphNode> {
  direction: "LR" | "TD";
  /** Lines run at right angles. */
  isSquare?: boolean;
  /** Tells apart what belongs to a screen that is pointed out. */
  toneOf?: (screens: { from: number; to: number }) => "near" | "far" | "";
  draw: (node: N) => string;
}

export interface Chart<L extends GraphLink> {
  svg: string;
  w: number;
  h: number;
  links: Array<DrawnLink<L>>;
}

/** Lays out nodes, puts those without a line in rows below, and draws them with their lines and labels. */
export function drawGraph<N extends GraphNode, L extends ChartLink>(
  nodes: N[],
  links: L[],
  { direction, isSquare, toneOf = () => "", draw }: ChartOptions<N>,
): Chart<L> {
  const linked = new Set(links.flatMap(({ from, to }) => [from, to]));
  const joined = nodes.filter((node) => linked.has(node.id));
  const alone = nodes.filter((node) => !linked.has(node.id));
  const drawn = joined.length > 0 ? layoutGraph(joined, links, direction, isSquare) : { width: 0, height: 0, links: [] };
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
        y += row + 20;
        row = 0;
      }
      Object.assign(node, { x, y });
      x += node.w + 20;
      row = Math.max(row, node.h);
      width = Math.max(width, x - 20 + PAD);
    }
    height = y + row + PAD;
  }

  const mark = `map-arrow-${++markers}`;
  const arrow = (id: string, name: string): string =>
    `<marker id="${id}" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="${name}" d="M 1.5 1.5 L 8.5 5 L 1.5 8.5 z"/></marker>`;
  const toned = (name: string, link: L): string => [name, toneOf(link.screens)].filter(Boolean).join(" ");
  const ends = (link: L): string => `data-from="${link.screens.from}" data-to="${link.screens.to}"`;
  for (const { link, path } of [...drawn.links].sort((a, b) => Number(toneOf(a.link.screens) === "near") - Number(toneOf(b.link.screens) === "near"))) {
    parts.push(
      `<path class="${toned("map-line", link)}" ${ends(link)} d="${path}" marker-end="url(#${mark}${toneOf(link.screens) === "near" ? "-near" : ""})"/>`,
    );
  }
  for (const { link, label } of drawn.links) {
    if (!label) continue;
    const { w, h } = link.label!;
    const top = label.y - ((link.lines.length - 1) * 14) / 2;
    const text = link.lines.map(
      (line, index) =>
        `<text class="${line.isCondition ? "map-when" : "map-way"}" data-node="${escapeXml(line.nodeId)}" x="${fmt(label.x)}" y="${fmt(top + index * 14 + SMALL * 0.36)}" text-anchor="middle">${escapeXml(line.text)}</text>`,
    );
    parts.push(
      `<g class="${toned("map-label", link)}" ${ends(link)}><rect x="${fmt(label.x - w / 2)}" y="${fmt(label.y - h / 2)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(Math.min(11, h / 2))}"/>${text.join("")}</g>`,
    );
  }
  parts.push(...nodes.map(draw));

  const [w, h] = [Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height))];
  const defs = `<defs>${arrow(mark, "map-arrow")}${arrow(`${mark}-near`, "map-arrow near")}</defs>`;
  return {
    svg: `<svg class="screen-map" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${parts.join("")}</svg>`,
    w,
    h,
    links: drawn.links,
  };
}

interface Card extends GraphNode {
  screen: MapScreen;
  number: number;
  name: string;
  detail: string;
}

/** Drawn on a tile, 16 by 16. */
const ICONS = {
  screen: "M4 2.8h8c.6 0 1 .4 1 1v8.4c0 .6-.4 1-1 1H4c-.6 0-1-.4-1-1V3.8c0-.6.4-1 1-1zM3.2 5.8h9.6",
  start: "M5.8 4v8l6-4z",
  missing: "M8 4.2v4.6M8 11.6h.01",
};
const CARD = { h: 52, least: 128, most: 216, tile: 28 };
const TEXT_LEFT = 12 + CARD.tile + 10;

export function drawScreenMap(map: ScreenMap, { cards, direction, current, textWidth = estimateTextWidth, hasPages }: MapOptions): MapPicture {
  const pageRoom = hasPages ? PAGE_ROOM : 0;
  const nodes = map.screens.map((screen, number): Card => {
    const place = { id: screen.id, x: 0, y: 0, screen, number };
    if (cards === "small" || screen.kind === "rest") {
      const name = shorten(screen.id, 150, NAME, 600, textWidth);
      return { ...place, name, detail: "", w: Math.max(56, textWidth(name, NAME, 600) + 24 + (screen.kind === "screen" ? pageRoom : 0)), h: 30 };
    }
    const room = CARD.most - TEXT_LEFT - 14 - pageRoom;
    const name = shorten(screen.id, room, NAME, 600, textWidth);
    const start = screen.isStart ? "Start" : "";
    const names = [start, screen.states.join(" · ")].filter(Boolean).join(" · ");
    const short = [start, screen.states.length > 0 ? `${screen.states.length} states` : ""].filter(Boolean).join(" · ");
    const detail = screen.kind === "missing" ? "Not drawn yet" : textWidth(names, SMALL, 400) <= room ? names : short;
    const text = Math.max(textWidth(name, NAME, 600), textWidth(detail, SMALL, 400));
    return { ...place, name, detail, w: Math.min(CARD.most, Math.max(CARD.least, text + TEXT_LEFT + 14 + pageRoom)), h: CARD.h };
  });

  const numberOf = new Map(map.screens.map((screen, index) => [screen.id, index]));
  const links = map.links.map(({ from, to, ways }): ChartLink => ({
    from,
    to,
    screens: { from: numberOf.get(from)!, to: numberOf.get(to)! },
    ...(cards === "small" ? { lines: [], label: null } : linkLabel(ways, textWidth)),
  }));
  const pointed = current === undefined ? undefined : numberOf.get(current);
  const isNear = ({ from, to }: { from: number; to: number }): boolean => from === pointed || to === pointed;
  const near = new Set(links.filter((link) => isNear(link.screens)).flatMap(({ from, to }) => [from, to]));
  const baselineOf = ({ y, h, detail }: Card): number => y + h / 2 + NAME * 0.36 - (detail ? 8 : 0);

  const draw = (card: Card): string => {
    const { screen, number, name, detail, x, y, w, h } = card;
    const tone = screen.id === current ? "current" : current === undefined ? "" : near.has(screen.id) ? "near" : "far";
    const classes = ["map-card", `map-${screen.kind}`, tone, screen.isStart ? "start" : ""].filter(Boolean).join(" ");
    const isFull = h === CARD.h;
    const write = (text: string, type: string, left: number, top: number): string =>
      `<text class="${type}" x="${fmt(left)}" y="${fmt(top)}">${escapeXml(text)}</text>`;
    const inside = [`<rect class="map-box" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${isFull ? 13 : 9}"/>`];
    if (isFull) {
      const icon = ICONS[screen.kind === "missing" ? "missing" : screen.isStart ? "start" : "screen"];
      inside.push(
        `<rect class="map-tile" x="${fmt(x + 12)}" y="${fmt(y + 12)}" width="${CARD.tile}" height="${CARD.tile}" rx="8"/>`,
        `<path class="map-icon" transform="translate(${fmt(x + 18)} ${fmt(y + 18)})" d="${icon}"/>`,
      );
    }
    const left = x + (isFull ? TEXT_LEFT : 12);
    inside.push(write(name, "map-name", left, baselineOf(card)));
    if (detail) inside.push(write(detail, "map-states", left, baselineOf(card) + 16));
    if (screen.isStart && !isFull) {
      const badge = textWidth("Start", 9.5, 600) + 12;
      inside.push(
        `<rect class="map-badge" x="${fmt(x + 8)}" y="${fmt(y - 13)}" width="${fmt(badge)}" height="16" rx="8"/><text class="map-badge-text" x="${fmt(x + 8 + badge / 2)}" y="${fmt(y - 1.6)}" text-anchor="middle">Start</text>`,
      );
    }
    return `<g class="${classes}" data-screen="${number}"><title>${escapeXml(screen.id)}</title>${inside.join("")}</g>`;
  };

  const { svg, w, h } = drawGraph(nodes, links, { direction, toneOf: (ends) => (pointed === undefined ? "" : isNear(ends) ? "near" : "far"), draw });
  return {
    svg,
    w,
    h,
    areas: nodes
      .filter(({ screen }) => screen.kind === "screen")
      .map((card) => ({ screen: card.id, x: card.x, y: card.y, w: card.w, h: card.h, page: { x: card.x + card.w - 9, y: baselineOf(card) } })),
  };
}

/** Smaller than this, names cannot be read any more. */
const READABLE = 0.62;
/** Cards with states and conditions are worth smaller names. */
const LEAST_FULL = 0.5;

const scaleOf = ({ w, h }: MapPicture, room: { w: number; h: number }): number => Math.min(1, room.w / w, room.h / h);

/** Where a screen sits: on the whole map when that fits, else among the screens beside it. Null when nothing is linked with it. */
export function placeOnMap(
  map: ScreenMap,
  id: string,
  room: { w: number; h: number },
  options: Pick<MapOptions, "textWidth" | "hasPages"> = {},
): MapPicture | null {
  if (!map.links.some(({ from, to }) => from === id || to === id)) return null;
  const linked = new Set(map.links.flatMap(({ from, to }) => [from, to]));
  const draw = (shown: ScreenMap): MapPicture => drawScreenMap(shown, { ...options, cards: "small", direction: "LR", current: id });
  const whole = draw({ screens: map.screens.filter((screen) => linked.has(screen.id)), links: map.links });
  return scaleOf(whole, room) >= READABLE ? whole : draw(mapAround(map, id));
}

/** The whole map in the form that stays largest in a room. */
export function fitScreenMap(map: ScreenMap, room: { w: number; h: number }, options: Omit<MapOptions, "cards" | "direction" | "current">): MapPicture {
  const forms: Array<Pick<MapOptions, "cards" | "direction">> = [
    { cards: "full", direction: "LR" },
    { cards: "full", direction: "TD" },
    { cards: "small", direction: "TD" },
  ];
  const drawn = forms.map((form) => drawScreenMap(map, { ...options, ...form }));
  const largest = (some: MapPicture[]): MapPicture => some.reduce((best, picture) => (scaleOf(picture, room) > scaleOf(best, room) + 0.05 ? picture : best));
  const names = drawn.pop()!;
  const full = largest(drawn);
  return scaleOf(full, room) >= LEAST_FULL ? full : largest([full, names]);
}
