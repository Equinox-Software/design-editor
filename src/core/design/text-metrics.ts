// Rough text metrics shared by the layout, checks, preview and image export.

import { type DesignNode, textOfNode } from "./model.ts";

/** Height of a line of text in its own font size, unless the layer says otherwise. */
export const DEFAULT_LINE_HEIGHT = 1.3;

/** Per-code-unit widths for ASCII; other code points use the 0.55 em fallback. */
const ASCII_WIDTHS = new Float64Array(128);
for (let code = 0; code < 128; code += 1) {
  const ch = String.fromCharCode(code);
  if (ch === " ") ASCII_WIDTHS[code] = 0.3;
  else if ("iljtf.,:;!'|`".includes(ch)) ASCII_WIDTHS[code] = 0.3;
  else if ("mwMW@".includes(ch)) ASCII_WIDTHS[code] = 0.9;
  else if (code >= 65 && code <= 90) ASCII_WIDTHS[code] = 0.66;
  else if (code >= 48 && code <= 57) ASCII_WIDTHS[code] = 0.56;
  else ASCII_WIDTHS[code] = 0.55;
}

/** Estimated rendered width of a line, in px. */
export function estimateTextWidth(text: string, fontSize: number, fontWeight = 400, letterSpacing = 0): number {
  let em = 0;
  let count = 0;
  let index = 0;
  while (index < text.length) {
    const unit = text.charCodeAt(index);
    let step = 1;
    if (unit < 128) {
      em += ASCII_WIDTHS[unit];
    } else {
      // Surrogate pairs count as one character, like for-of iteration.
      if (unit >= 0xd800 && unit <= 0xdbff) {
        const next = text.charCodeAt(index + 1);
        if (next >= 0xdc00 && next <= 0xdfff) step = 2;
      }
      em += 0.55;
    }
    count += 1;
    index += step;
  }
  return em * fontSize * (fontWeight >= 600 ? 1.06 : 1) + Math.max(0, count - 1) * letterSpacing;
}

export type TextWidth = (text: string, fontSize: number, fontWeight: number) => number;

/**
 * Wraps like the canvas text layers do: explicit newlines kept, words broken
 * at spaces, over-long words broken anywhere. When `letterSpacing` is built
 * into the measurement, use `wrapTextSpaced` for the linear fast path.
 */
export function wrapText(text: string, maxWidth: number, fontSize: number, fontWeight = 400, widthOf: TextWidth = estimateTextWidth): string[] {
  if (widthOf === estimateTextWidth) return wrapTextSpaced(text, maxWidth, fontSize, fontWeight, 0);
  const lines: string[] = [];
  const fits = (line: string): boolean => maxWidth <= 0 || widthOf(line, fontSize, fontWeight) <= maxWidth;
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const ch of paragraph) {
      if (line !== "" && !fits(line + ch)) {
        const space = line.lastIndexOf(" ");
        if (space > 0 && ch !== " ") {
          lines.push(line.slice(0, space));
          line = line.slice(space + 1) + ch;
        } else {
          lines.push(line);
          line = ch === " " ? "" : ch;
        }
      } else {
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Linear-time wrapping for the built-in width estimate with letter spacing. */
export function wrapTextSpaced(text: string, maxWidth: number, fontSize: number, fontWeight = 400, letterSpacing = 0): string[] {
  const lines: string[] = [];
  const weightFactor = fontWeight >= 600 ? 1.06 : 1;
  for (const paragraph of text.split("\n")) {
    const length = paragraph.length;
    let lineStart = 0;
    let lineEm = 0;
    let lineCount = 0;
    let lastSpaceOffset = -1;
    let tailEm = 0;
    let tailCount = 0;
    let index = 0;
    while (index < length) {
      const unit = paragraph.charCodeAt(index);
      let step = 1;
      let em: number;
      if (unit < 128) {
        em = ASCII_WIDTHS[unit];
      } else {
        if (unit >= 0xd800 && unit <= 0xdbff) {
          const next = paragraph.charCodeAt(index + 1);
          if (next >= 0xdc00 && next <= 0xdfff) step = 2;
        }
        em = 0.55;
      }
      const nextEm = lineEm + em;
      const nextCount = lineCount + 1;
      const width = nextEm * fontSize * weightFactor + Math.max(0, nextCount - 1) * letterSpacing;
      const fits = maxWidth <= 0 || width <= maxWidth;
      const isSpace = unit === 32;
      if (lineCount > 0 && !fits) {
        if (lastSpaceOffset > lineStart && !isSpace) {
          lines.push(paragraph.slice(lineStart, lastSpaceOffset));
          lineStart = lastSpaceOffset + 1;
          lineEm = tailEm + em;
          lineCount = tailCount + 1;
          lastSpaceOffset = -1;
          tailEm = 0;
          tailCount = 0;
        } else {
          lines.push(paragraph.slice(lineStart, index));
          if (isSpace) {
            lineStart = index + step;
            lineEm = 0;
            lineCount = 0;
          } else {
            lineStart = index;
            lineEm = em;
            lineCount = 1;
          }
          lastSpaceOffset = -1;
          tailEm = 0;
          tailCount = 0;
        }
      } else {
        lineEm = nextEm;
        lineCount = nextCount;
        if (isSpace) {
          lastSpaceOffset = index;
          tailEm = 0;
          tailCount = 0;
        } else if (lastSpaceOffset >= 0) {
          tailEm += em;
          tailCount += 1;
        }
      }
      index += step;
    }
    lines.push(paragraph.slice(lineStart));
  }
  return lines;
}

/** Number of lines a text takes at a width. */
export type CountLines = (node: DesignNode, width: number) => number;

export const estimateLines: CountLines = (node, width) =>
  wrapTextSpaced(textOfNode(node), width, node.fontSize, node.fontWeight, node.letterSpacing ?? 0).length;
