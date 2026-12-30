// The pieces all Mermaid diagrams are drawn with: plain SVG, built from escaped text only.

import { estimateTextWidth, type TextWidth, wrapText } from "../../core/design/text-metrics.ts";
import { escapeHtml } from "../../shared/text.ts";

let markers = 0;

/** Markers are found by an id that no other diagram on the page may have. */
export const nextMarkerId = (name: string): string => `${name}-${++markers}`;

export const arrowMarker = (id: string): string =>
  `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="mm-arrow-head" d="M 0 0 L 10 5 L 0 10 z" /></marker>`;

export function svgDocument(width: number, height: number, label: string, body: string): string {
  const w = Math.max(80, Math.ceil(width));
  const h = Math.max(40, Math.ceil(height));
  return (
    `<svg class="mermaid-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(label)}" xmlns="http://www.w3.org/2000/svg">` +
    `<title>${escapeHtml(label)}</title>${body}</svg>`
  );
}

/** The lines of a label, broken where they get wider than `maxWidth`. */
export function labelLines(label: string, maxWidth = 0, size = 12, textWidth: TextWidth = estimateTextWidth): string[] {
  return label.split(/<br\s*\/?>/i).flatMap((line) => wrapText(line, maxWidth, size, 500, textWidth));
}

/** About how wide the lines of a label get. */
export const widthOfLines = (lines: string[]): number => Math.max(0, ...lines.map((line) => line.length)) * 6.9;

/** Multi-line text, centered unless it has another anchor; y is the middle of the block. */
export function drawText(lines: string[], x: number, y: number, cls: string, lineHeight = 16, anchor = "middle"): string {
  const top = y - ((lines.length - 1) * lineHeight) / 2;
  const spans = lines.map((line, index) => `<tspan x="${x}" y="${top + index * lineHeight}">${escapeHtml(line)}</tspan>`).join("");
  return `<text class="${cls}" text-anchor="${anchor}" dominant-baseline="middle">${spans}</text>`;
}
