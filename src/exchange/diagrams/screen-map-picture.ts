// Draws the map of the screens: a card for each, and lines between them. A small version
// shows where a single screen sits on it.

import { type TextWidth, estimateTextWidth } from "../../core/design/text-metrics.ts";
import { type MapScreen, type ScreenMap, mapAround } from "./screen-map.ts";
import { shorten, SMALL, type ChartLink, linkLabel, drawGraph } from "./chart.ts";
import { escapeXml } from "../image/xml.ts";
import { round } from "./graph-paths.ts";
import type { GraphNode } from "./graph-ranks.ts";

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

const NAME = 12.5;

const PAGE_ROOM = 30;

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

const isLarge = ({ h }: Card): boolean => h === CARD.h;
const baselineOf = ({ y, h, detail }: Card): number => y + h / 2 + NAME * 0.36 - (detail ? 8 : 0);

/** What stands below the name: the states by name, or their number where the names do not fit. */
function detailOf({ kind, isStart, states }: MapScreen, room: number, textWidth: TextWidth): string {
  if (kind === "missing") return "Not drawn yet";
  const withStart = (text: string): string => [isStart ? "Start" : "", text].filter(Boolean).join(" · ");
  const names = withStart(states.join(" · "));
  return textWidth(names, SMALL, 400) <= room ? names : withStart(states.length > 0 ? `${states.length} states` : "");
}

function measureCard(screen: MapScreen, number: number, cards: MapCards, pageRoom: number, textWidth: TextWidth): Card {
  const place = { id: screen.id, x: 0, y: 0, screen, number };
  if (cards === "small" || screen.kind === "rest") {
    const name = shorten(screen.id, 150, NAME, 600, textWidth);
    return { ...place, name, detail: "", w: Math.max(56, textWidth(name, NAME, 600) + 24 + (screen.kind === "screen" ? pageRoom : 0)), h: 30 };
  }
  const room = CARD.most - TEXT_LEFT - 14 - pageRoom;
  const name = shorten(screen.id, room, NAME, 600, textWidth);
  const detail = detailOf(screen, room, textWidth);
  const text = Math.max(textWidth(name, NAME, 600), textWidth(detail, SMALL, 400));
  return { ...place, name, detail, w: Math.min(CARD.most, Math.max(CARD.least, text + TEXT_LEFT + 14 + pageRoom)), h: CARD.h };
}

function drawTile({ screen, x, y }: Card): string {
  const icon = ICONS[screen.kind === "missing" ? "missing" : screen.isStart ? "start" : "screen"];
  return (
    `<rect class="map-tile" x="${round(x + 12)}" y="${round(y + 12)}" width="${CARD.tile}" height="${CARD.tile}" rx="8"/>` +
    `<path class="map-icon" transform="translate(${round(x + 18)} ${round(y + 18)})" d="${icon}"/>`
  );
}

function drawStartBadge({ x, y }: Card, textWidth: TextWidth): string {
  const width = textWidth("Start", 9.5, 600) + 12;
  return `<rect class="map-badge" x="${round(x + 8)}" y="${round(y - 13)}" width="${round(width)}" height="16" rx="8"/><text class="map-badge-text" x="${round(x + 8 + width / 2)}" y="${round(y - 1.6)}" text-anchor="middle">Start</text>`;
}

function drawCard(card: Card, tone: string, textWidth: TextWidth): string {
  const { screen, number, name, detail, x, y, w, h } = card;
  const classes = ["map-card", `map-${screen.kind}`, tone, screen.isStart ? "start" : ""].filter(Boolean).join(" ");
  const left = x + (isLarge(card) ? TEXT_LEFT : 12);
  const write = (text: string, type: string, top: number): string => `<text class="${type}" x="${round(left)}" y="${round(top)}">${escapeXml(text)}</text>`;
  const inside = [
    `<rect class="map-box" x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${isLarge(card) ? 13 : 9}"/>`,
    isLarge(card) ? drawTile(card) : "",
    write(name, "map-name", baselineOf(card)),
    detail ? write(detail, "map-states", baselineOf(card) + 16) : "",
    screen.isStart && !isLarge(card) ? drawStartBadge(card, textWidth) : "",
  ];
  return `<g class="${classes}" data-screen="${number}"><title>${escapeXml(screen.id)}</title>${inside.join("")}</g>`;
}

export function drawScreenMap(map: ScreenMap, { cards, direction, current, textWidth = estimateTextWidth, hasPages }: MapOptions): MapPicture {
  const nodes = map.screens.map((screen, number) => measureCard(screen, number, cards, hasPages ? PAGE_ROOM : 0, textWidth));
  const numberOf = new Map(map.screens.map((screen, index) => [screen.id, index]));
  const links = map.links.map(({ from, to, ways }): ChartLink => ({
    from,
    to,
    screens: { from: numberOf.get(from)!, to: numberOf.get(to)! },
    ...(cards === "small" ? { lines: [], label: null } : linkLabel(ways, textWidth)),
  }));

  const pointed = current === undefined ? undefined : numberOf.get(current);
  const isNear = ({ from, to }: ChartLink["screens"]): boolean => from === pointed || to === pointed;
  const near = new Set(links.filter((link) => isNear(link.screens)).flatMap(({ from, to }) => [from, to]));
  const toneOfCard = ({ id }: Card): string => (id === current ? "current" : current === undefined ? "" : near.has(id) ? "near" : "far");

  const { svg, w, h } = drawGraph(nodes, links, {
    direction,
    toneOf: (ends) => (pointed === undefined ? "" : isNear(ends) ? "near" : "far"),
    draw: (card) => drawCard(card, toneOfCard(card), textWidth),
  });
  const areas = nodes
    .filter(({ screen }) => screen.kind === "screen")
    .map((card) => ({ screen: card.id, x: card.x, y: card.y, w: card.w, h: card.h, page: { x: card.x + card.w - 9, y: baselineOf(card) } }));
  return { svg, w, h, areas };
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
