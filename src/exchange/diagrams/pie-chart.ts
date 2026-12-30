// Mermaid pie charts.

import { escapeHtml } from "../../shared/text.ts";
import { round } from "./graph-paths.ts";
import { drawText, svgDocument, widthOfLines } from "./mermaid-svg.ts";

const COLORS = ["#4f6bf0", "#f2b84b", "#4caf7d", "#d96c4f", "#8b5cf6", "#2fa8a0", "#c85b9e", "#8a8f3a"];
const RADIUS = 70;
const CENTER_X = 86;
const LEGEND_X = CENTER_X + RADIUS + 32;
const LEGEND_ROW = 22;
const FULL_TURN = Math.PI * 2;

interface Slice {
  label: string;
  value: number;
}

function parsePie(source: string): { title: string; slices: Slice[] } {
  let title = "";
  const slices: Slice[] = [];
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    const heading = line.match(/^(?:pie.*?\b)?title\s+(.*)$/);
    const slice = line.match(/^"([^"]*)"\s*:\s*(\d+(?:\.\d+)?)$/);
    if (heading) title = heading[1].trim();
    else if (slice) slices.push({ label: slice[1], value: Number(slice[2]) });
  }
  return { title, slices };
}

function drawSlice(start: number, sweep: number, centerY: number, color: string): string {
  if (sweep >= FULL_TURN - 0.0001) return `<circle class="mm-pie-slice" cx="${CENTER_X}" cy="${round(centerY)}" r="${RADIUS}" style="fill: ${color}" />`;
  const edge = (angle: number): string => `${round(CENTER_X + RADIUS * Math.cos(angle))} ${round(centerY + RADIUS * Math.sin(angle))}`;
  const isLarge = sweep > Math.PI ? 1 : 0;
  return `<path class="mm-pie-slice" style="fill: ${color}" d="M ${CENTER_X} ${round(centerY)} L ${edge(start)} A ${RADIUS} ${RADIUS} 0 ${isLarge} 1 ${edge(start + sweep)} Z" />`;
}

const drawLegend = (label: string, percent: number, top: number, right: number, color: string): string =>
  `<g class="mm-legend"><rect x="${LEGEND_X}" y="${top}" width="11" height="11" rx="2" style="fill: ${color}" />` +
  `<text class="mm-legend-label" x="${LEGEND_X + 17}" y="${top + 9}">${escapeHtml(label)}</text>` +
  `<text class="mm-legend-value" x="${right}" y="${top + 9}" text-anchor="end">${percent}%</text></g>`;

export function renderPie(source: string): string | null {
  const { title, slices } = parsePie(source);
  const total = slices.reduce((sum, { value }) => sum + value, 0);
  if (total <= 0) return null;

  const top = title ? 34 : 12;
  const centerY = top + RADIUS + 6;
  const width = LEGEND_X + Math.max(...slices.map(({ label }) => widthOfLines([label]) + 70)) + 12;
  const height = Math.max(centerY + RADIUS + 16, top + slices.length * LEGEND_ROW + 16);
  const pie: string[] = [];
  const legend: string[] = [];
  let angle = -Math.PI / 2;
  for (const [index, { label, value }] of slices.entries()) {
    const color = COLORS[index % COLORS.length];
    const sweep = (value / total) * FULL_TURN;
    pie.push(drawSlice(angle, sweep, centerY, color));
    legend.push(drawLegend(label, Math.round((value / total) * 100), top + index * LEGEND_ROW, width - 12, color));
    angle += sweep;
  }
  const heading = title ? drawText([title], width / 2, 16, "mm-title", 18) : "";
  return svgDocument(width, height, `Mermaid pie chart${title ? `: ${title}` : ""}`, `${heading}${pie.join("")}${legend.join("")}`);
}
