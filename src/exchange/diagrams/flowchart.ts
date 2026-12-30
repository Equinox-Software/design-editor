// Draws Mermaid flowcharts. graph-layout.ts places the boxes and lines.

import type { TextWidth } from "../../core/design/text-metrics.ts";
import { type FlowBox, type FlowEdge, parseFlowchart } from "./flowchart-parser.ts";
import { type DrawnLink, layoutGraph } from "./graph-layout.ts";
import { round } from "./graph-paths.ts";
import type { GraphLink, GraphNode } from "./graph-ranks.ts";
import { arrowMarker, drawText, labelLines, nextMarkerId, svgDocument } from "./mermaid-svg.ts";

interface FlowNode extends FlowBox, GraphNode {
  lines: string[];
}

function sizedNode(box: FlowBox, textWidth: TextWidth): FlowNode {
  const lines = labelLines(box.label, 190, 12, textWidth);
  const width = Math.max(...lines.map((line) => textWidth(line, 12, 500))) + 32;
  const height = lines.length * 16 + 18;
  const place = { ...box, lines, x: 0, y: 0 };
  if (box.shape === "diamond") return { ...place, w: width * 1.3 + 16, h: height + 28 };
  if (box.shape !== "circle") return { ...place, w: Math.max(54, width), h: Math.max(34, height) };
  const diameter = Math.max(width, height) + 10;
  return { ...place, w: diameter, h: diameter };
}

const polygon = (points: Array<[x: number, y: number]>): string =>
  `<polygon class="mm-shape" points="${points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ")}" />`;

function drawShape({ shape, x, y, w, h }: FlowNode): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (shape === "circle") return `<circle class="mm-shape" cx="${round(cx)}" cy="${round(cy)}" r="${round(Math.min(w, h) / 2)}" />`;
  if (shape === "diamond")
    return polygon([
      [cx, y],
      [x + w, cy],
      [cx, y + h],
      [x, cy],
    ]);
  if (shape === "hex") {
    const inset = Math.min(18, w / 4);
    return polygon([
      [x + inset, y],
      [x + w - inset, y],
      [x + w, cy],
      [x + w - inset, y + h],
      [x + inset, y + h],
      [x, cy],
    ]);
  }
  const radius = shape === "stadium" ? h / 2 : shape === "round" ? 14 : 8;
  return `<rect class="mm-shape" x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${round(radius)}" />`;
}

const drawNode = (node: FlowNode): string =>
  `<g class="mm-node mm-${node.shape}">${drawShape(node)}${drawText(node.lines, node.x + node.w / 2, node.y + node.h / 2, "mm-label")}</g>`;

interface FlowRoute extends GraphLink {
  edge: FlowEdge;
  lines: Array<{ line: string; isCondition: boolean }>;
}

/** One line for edges between the same nodes, with all their labels on it. */
function flowRoutes(edges: FlowEdge[], textWidth: TextWidth): FlowRoute[] {
  const merged = new Map<string, FlowEdge>();
  for (const edge of edges) {
    const isLoop = edge.from === edge.to;
    const key = JSON.stringify(isLoop ? [edge.from] : [edge.from, edge.to, edge.dashed, edge.thick, edge.arrow, edge.both]);
    const known = merged.get(key);
    if (known) known.label = [...new Set([known.label, edge.label].filter(Boolean))].join("<br>");
    else merged.set(key, { ...edge });
  }
  return [...merged.values()].map((edge) => {
    const lines = edge.label
      ? labelLines(edge.label).flatMap((text) => labelLines(text, 150, 11, textWidth).map((line) => ({ line, isCondition: text.startsWith("when ") })))
      : [];
    const label = lines.length > 0 ? { w: Math.max(...lines.map(({ line }) => textWidth(line, 11, 400))) + 18, h: lines.length * 14 + 6 } : null;
    return { edge, lines, from: edge.from, to: edge.to, label };
  });
}

function drawLine({ link: { edge }, path }: DrawnLink<FlowRoute>, arrowId: string): string {
  const classes = ["mm-edge", edge.dashed ? "mm-dashed" : "", edge.thick ? "mm-thick" : ""].filter(Boolean).join(" ");
  const ends = `${edge.both ? ` marker-start="url(#${arrowId})"` : ""}${edge.arrow ? ` marker-end="url(#${arrowId})"` : ""}`;
  return `<path class="${classes}" d="${path}"${ends} />`;
}

function drawLabel({ link, label }: DrawnLink<FlowRoute>): string {
  if (!label) return "";
  const { w, h } = link.label!;
  const text = link.lines.map(({ line, isCondition }, index) =>
    drawText([line], round(label.x), round(label.y + (index - (link.lines.length - 1) / 2) * 14), isCondition ? "mm-edge-text mm-when" : "mm-edge-text"),
  );
  return `<g class="mm-edge-label"><rect x="${round(label.x - w / 2)}" y="${round(label.y - h / 2)}" width="${round(w)}" height="${round(h)}" rx="7" />${text.join("")}</g>`;
}

export function renderFlowchart(source: string, textWidth: TextWidth): string | null {
  const parsed = parseFlowchart(source);
  if (!parsed) return null;
  const nodes = parsed.boxes.map((box) => sizedNode(box, textWidth));
  const { width, height, links } = layoutGraph(nodes, flowRoutes(parsed.edges, textWidth), parsed.direction);
  const arrowId = nextMarkerId("mm-arrow");
  const lines = links.map((link) => drawLine(link, arrowId));
  const body = `<defs>${arrowMarker(arrowId)}</defs>${lines.join("")}${links.map(drawLabel).join("")}${nodes.map(drawNode).join("")}`;
  return svgDocument(width, height, "Mermaid flowchart", body);
}
