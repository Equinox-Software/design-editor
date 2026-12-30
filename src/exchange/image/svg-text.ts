// Draws text layers as SVG, with the formats of their runs.

import type { Dressed } from "../../core/components/looks.ts";
import { type DesignNode, type TextRun, textOfNode } from "../../core/design/model.ts";
import { DEFAULT_LINE_HEIGHT, estimateTextWidth, wrapText, wrapTextSpaced } from "../../core/design/text-metrics.ts";
import { colorOf, type RenderContext } from "./render-context.ts";
import { escapeXml, fmt } from "./xml.ts";

const ANCHORS = { left: { anchor: "start", share: 0 }, center: { anchor: "middle", share: 1 / 2 }, right: { anchor: "end", share: 1 } } as const;
const SAFE_LINK = /^(https?:|mailto:|#|\/|\.{0,2}\/)/i;

function linesOf(node: DesignNode, text: string, width: number, { textWidth }: RenderContext): string[] {
  const { fontSize, fontWeight, letterSpacing = 0 } = node;
  if (textWidth === estimateTextWidth) return wrapTextSpaced(text, width, fontSize, fontWeight, letterSpacing);
  const spaced = (part: string, size: number, weight: number): number => textWidth(part, size, weight) + Math.max(0, [...part].length - 1) * letterSpacing;
  return wrapText(text, width, fontSize, fontWeight, spaced);
}

interface Segment {
  text: string;
  run: TextRun;
}

/** Maps each character of the wrapped lines back to its run. The spaces and breaks between lines are in no line. */
function segmentsOf(lines: string[], text: string, runs: TextRun[]): Segment[][] {
  const runAt = runs.flatMap((run) => Array.from({ length: run.text.length }, () => run));
  let cursor = 0;
  return lines.map((line) => {
    const segments: Segment[] = [];
    for (const char of line) {
      while (cursor < text.length && text[cursor] !== char && (text[cursor] === " " || text[cursor] === "\n")) cursor += 1;
      const run = runAt[Math.min(cursor, runAt.length - 1)];
      cursor += 1;
      const last = segments.at(-1);
      if (last?.run === run) last.text += char;
      else segments.push({ text: char, run });
    }
    return segments;
  });
}

function drawSegment({ text, run }: Segment, place: string, node: DesignNode, ctx: RenderContext): string {
  const { color = node.textColor, bold, link, fontFamily } = run;
  const weight = bold ? Math.max(600, Math.min(900, node.fontWeight + 200)) : node.fontWeight;
  const family = fontFamily ? ` font-family="${escapeXml(fontFamily)}"` : "";
  const underline = link ? ' text-decoration="underline"' : "";
  const span = `<tspan ${place} font-weight="${weight}" fill="${colorOf(ctx, color)}"${family}${underline}>${escapeXml(text)}</tspan>`;
  return link && SAFE_LINK.test(link) ? `<a href="${escapeXml(link)}">${span}</a>` : span;
}

/** Draws a text in a box that is `width` wide. */
export function renderText({ node, font, uppercase }: Dressed, x: number, y: number, width: number, ctx: RenderContext): string {
  const { fontSize, letterSpacing, runs, fontFamily = font } = node;
  const text = uppercase ? textOfNode(node).toUpperCase() : textOfNode(node);
  const lines = linesOf(node, text, width, ctx);
  const { anchor, share } = ANCHORS[node.align];
  const lineHeight = fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT);
  const placeOf = (index: number): string => `x="${fmt(x + width * share)}" y="${fmt(y + fontSize * 0.8 + index * lineHeight)}"`;
  const plain = (index: number, line: string): string => `<tspan ${placeOf(index)}>${escapeXml(line) || "&#160;"}</tspan>`;
  const spans = runs?.length
    ? segmentsOf(lines, text, runs).map((segments, index) =>
        segments.length > 0 ? segments.map((segment) => drawSegment(segment, placeOf(index), node, ctx)).join("") : plain(index, ""),
      )
    : lines.map((line, index) => plain(index, line));
  const family = fontFamily ? ` font-family="${escapeXml(fontFamily)}"` : "";
  const spacing = letterSpacing ? ` letter-spacing="${fmt(letterSpacing)}"` : "";
  return `<text font-size="${fmt(fontSize)}" font-weight="${node.fontWeight}" fill="${colorOf(ctx, node.textColor)}"${family}${spacing} text-anchor="${anchor}" xml:space="preserve">${spans.join("")}</text>`;
}
