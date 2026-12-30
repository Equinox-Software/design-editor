// Charts of screens and what belongs to them: boxes, and lines between them that say what
// leads where.

import { type DrawnLink, layoutGraph } from "./graph-layout.ts";
import { type TextWidth, wrapText } from "../../core/design/text-metrics.ts";
import { escapeXml } from "../image/xml.ts";
import { round } from "./graph-paths.ts";
import type { GraphLink, GraphNode } from "./graph-ranks.ts";

export interface MapWay {
  text: string;
  when: string;
  nodeId: string;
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

export const SMALL = 10.5;

const LABEL_WIDTH = 140;
const MOST_WAYS = 4;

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
  toneOf?: (screens: ChartLink["screens"]) => Tone;
  draw: (node: N) => string;
}

export interface Chart<L extends GraphLink> {
  svg: string;
  w: number;
  h: number;
  links: Array<DrawnLink<L>>;
}

const NODE_GAP = 20;

/** Puts nodes without a line in rows below a chart, and returns how large it is with them. */
function placeAlone(nodes: GraphNode[], { width, height }: { width: number; height: number }, headRoom: number): { width: number; height: number } {
  const across = Math.max(width, Math.min(nodes.length, Math.ceil(Math.sqrt(nodes.length * 2))) * (nodes[0].w + NODE_GAP) + PAD * 2);
  let x = PAD;
  let y = height + PAD + headRoom;
  let rowHeight = 0;
  let widest = width;
  for (const node of nodes) {
    if (x > PAD && x + node.w > across - PAD) {
      x = PAD;
      y += rowHeight + NODE_GAP;
      rowHeight = 0;
    }
    Object.assign(node, { x, y });
    x += node.w + NODE_GAP;
    rowHeight = Math.max(rowHeight, node.h);
    widest = Math.max(widest, x - NODE_GAP + PAD);
  }
  return { width: widest, height: y + rowHeight + PAD };
}

const arrowMarker = (id: string, name: string): string =>
  `<marker id="${id}" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="${name}" d="M 1.5 1.5 L 8.5 5 L 1.5 8.5 z"/></marker>`;

type Tone = "near" | "far" | "";

const attributesOf = (name: string, { screens }: ChartLink, tone: Tone): string =>
  `class="${tone ? `${name} ${tone}` : name}" data-from="${screens.from}" data-to="${screens.to}"`;

const drawLine = ({ link, path }: DrawnLink<ChartLink>, tone: Tone, mark: string): string =>
  `<path ${attributesOf("map-line", link, tone)} d="${path}" marker-end="url(#${mark}${tone === "near" ? "-near" : ""})"/>`;

function drawLabel({ link, label }: DrawnLink<ChartLink>, tone: Tone): string {
  if (!label) return "";
  const { w, h } = link.label!;
  const top = label.y - ((link.lines.length - 1) * 14) / 2;
  const text = link.lines.map(
    (line, index) =>
      `<text class="${line.isCondition ? "map-when" : "map-way"}" data-node="${escapeXml(line.nodeId)}" x="${round(label.x)}" y="${round(top + index * 14 + SMALL * 0.36)}" text-anchor="middle">${escapeXml(line.text)}</text>`,
  );
  return `<g ${attributesOf("map-label", link, tone)}><rect x="${round(label.x - w / 2)}" y="${round(label.y - h / 2)}" width="${round(w)}" height="${round(h)}" rx="${round(Math.min(11, h / 2))}"/>${text.join("")}</g>`;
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
  const layout = joined.length > 0 ? layoutGraph(joined, links, direction, isSquare) : { width: 0, height: 0, links: [] };
  const hasNote = joined.length > 0 && alone.length > 0;
  const { width, height } = alone.length > 0 ? placeAlone(alone, layout, hasNote ? 26 : 0) : layout;

  const mark = `map-arrow-${++markers}`;
  const isNear = ({ link }: DrawnLink<L>): number => Number(toneOf(link.screens) === "near");
  const parts = [
    `<defs>${arrowMarker(mark, "map-arrow")}${arrowMarker(`${mark}-near`, "map-arrow near")}</defs>`,
    hasNote ? `<text class="map-note" x="${PAD}" y="${round(layout.height + PAD + 8)}">Not linked</text>` : "",
    ...layout.links.toSorted((a, b) => isNear(a) - isNear(b)).map((line) => drawLine(line, toneOf(line.link.screens), mark)),
    ...layout.links.map((line) => drawLabel(line, toneOf(line.link.screens))),
    ...nodes.map(draw),
  ];
  const w = Math.max(1, Math.ceil(width));
  const h = Math.max(1, Math.ceil(height));
  return {
    svg: `<svg class="screen-map" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join("")}</svg>`,
    w,
    h,
    links: layout.links,
  };
}
