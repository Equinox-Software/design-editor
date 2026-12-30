// Writes text with a compact bitmap font, which covers Latin letters.

import type { RasterCanvas } from "./raster-canvas.ts";
import type { Rgba } from "./raster-color.ts";
import { DEFAULT_LINE_HEIGHT, wrapText } from "../../core/design/text-metrics.ts";
import { decodeBase64Bytes } from "../../core/design/embedded.ts";
import type { DesignNode } from "../../core/design/model.ts";

const FONT_BASE64 =
  "AAAAAAAAAAAAAAAICAgICAAIAAAAFBQUAAAAAAAAAAoAHhQ+FAQAAAgcOhgMCioeCAAAMiw0CA4VJgAAABwUHBouJB4AAAAICAgAAAAAAAAABAgIGBgYCAgEAAgIBAQEBAQICAAIHAgEAAAAAAAAAAgIHggIAAAAAAAAAAAAAAgYEAAAAAAAHAAAAAAAAAAAAAAACAAAAAIEBAgIEBAAAAAcEjI6MhIcAAAADBwMDAwMHgAAABwSBgQIEB4AAAAcEgYMAhIcAAAABAwUFD4EBAAAABwQHAICEhwAAAAcEBwyEhIcAAAAHgQEDAgICAAAABwSFhwyMhwAAAAcFjISHgIcAAAAAAAIAAAACAAAAAAACAAAAAgIGAAABhwwHAYAAAAAAAA+AD4AAAAAAAAwDAIMMAAAAAAcMgYECAAIAAAAHBIuNjY+IBwAAAwMFBQeIiIAAAAcEhYcEhIeAAAAHBIwMDASHAAAABwWEhISFhwAAAAeEBAeEBAeAAAAHhAQHhAQEAAAABwSMDYyEh4AAAASEhIeEhISAAAAHggICAgIHgAAAA4GBgYGFBwAAAASFBgYFBYSAAAAEBAQEBAQHgAAADI2Pj4qIiIAAAASEhoaFhYWAAAAHBIyMjISHAAAABwSEhwQEBAAAAAcEjIyMhIcDAYAHhISHBQWEgAAABwSEAwCMhwAAAA+CAgICAgIAAAAMjIyMjISHAAAACIyEhQUDAgAAAAjIiouPhYWAAAAMhQMCBwWMgAAACIWHAwICAgAAAAeBgQIGBA+AAAADAgICAgICAgMABAQCAgEBAIAAAAcBAQEBAQEBBwADBwUEgAAAAAAAAAAAAAAAAAAPggEAAAAAAAAAAAAAAAcBh42HgAAABAQHBISEhwAAAAAAB4QMBAeAAAAAgIeFjIWHgAAAAAAHBI+EBwAAAAOCB4ICAgIAAAAAAAeFjIWHgIcABAQHBISEhIAAAAIABgICAgeAAAABAAcBAQEBAQ4ABAQFhwYFBYAAAAYCAgICAgOAAAAAAA+KioqKgAAAAAAHBISEhIAAAAAABwSMhIcAAAAAAAcEhISHBAQAAAAHhYyFh4CAgAAAB4YEBAQAAAAAAAcEBwCHAAAAAAIHBgYGAwAAAAAABISEhIeAAAAAAAyFhQcDAAAAAAAIio+NhYAAAAAABYcDBwSAAAAAAAyEhQMCAgQAAAAHgQIEB4AAAAOCAgIGAgICA4ACAgICAgICAgIABgICAwECAgIGAAAABgGAAAAAAAAAAAAAAAAAAAAAAAACAAICAgICAAACB44OB4MAAAAHBIQPBAQPgAAAAAAHhISHgAAAAAyFAweCB4IAAAACAgICAAICAgIABwQHBIWDAIcAAAUAAAAAAAAAAAAHCI8MDwiHAAAABwEHBwAAAAAAAAAABoUFBoAAAAAAAAAHgICAAAAAAAAAAAAAAAAAAAcIjw8NCIcAAAAPgAAAAAAAAAAAAwUDAAAAAAAAAAACAgeCAAeAAAADAQIHAAAAAAAAAwMBBwAAAAAAAwIAAAAAAAAAAAAAAAyMjIyPjAwAB48HAwMDAwMAAAAAAAIAAAAAAAAAAAAAAAAABAQAAgICBwAAAAAAAAcEhYcAAAAAAAAAAAUHh4UAAAAADA0FDoOFhIAAAA0NBA+ChIWAAAAMhQcOg4eEgAAAAAADAAIGBASHAAMDBQUHiIiAAAADAwUFB4iIgAAAAwMFBQeIiIAAAAMDBQUHiIiAAAADAwUFB4iIgAABAwMFBQeIiIAAAAOHBQWHCQmAAAAHBIwMDASHAwMAB4QEB4QEB4AAAAeEBAeEBAeAAAAHhAQHhAQHgAAAB4QEB4QEB4AAAAeCAgICAgeAAAAHggICAgIHgAAAB4ICAgICB4AAAAeCAgICAgeAAAAHBYSOhIWHAAAABISGhoWFhYAAAAcEjIyMhIcAAAAHBIyMjISHAAAABwSMjIyEhwAAAAcEjIyMhIcAAAAHBIyMjISHAAAAAAAFAwUAAAAAAAeFjY6OhI8AAAAMjIyMjISHAAAADIyMjIyEhwAAAAyMjIyMhIcAAAAMjIyMjISHAAAACIWHAwICAgAAAAQHBISEhwQAAAAHBY0NDYyPgAAGAgAHAYeNh4AAAQIABwGHjYeAAAIFAAcBh42HgAAGBQAHAYeNh4AAAAUABwGHjYeAAAUDAAcBh42HgAAAAAAPgo+KD4AAAAAAB4QMBAeDAwYCAAcEj4QHAAABAgAHBI+EBwAAAwUABwSPhAcAAAAFAAcEj4QHAAACAgAGAgICB4AAAQIABgICAgeAAAMFAAYCAgIHgAAABwAGAgICB4AAAAMHAYeMjIcAAAYFAAcEhISEgAAGAgAHBIyEhwAAAQIABwSMhIcAAAMFAAcEjISHAAAGBQAHBIyEhwAAAAUABwSMhIcAAAAAAgAHgAIAAAAAAAAHjY6MhwAABgIABISEhIeAAAECAASEhISHgAADBQAEhISEh4AAAAUABISEhIeAAAECAAyEhQMCAgQABAQHBISEhwQEAAUADISFAwICBA=";

const FONT_FIRST = 32;
const FONT_LAST = 126;
const LATIN_FIRST = 160;
const LATIN_LAST = 255;
const GLYPH_ROWS = 10;
const GLYPH_COLS = 6;

let fontBytes: Uint8Array | null = null;

const glyphData = (): Uint8Array => (fontBytes ??= decodeBase64Bytes(FONT_BASE64));

/** Signs the font lacks, by the one that looks most like them. */
const LOOKALIKES: Record<string, string> = {
  "\u2013": "-",
  "\u2014": "-",
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2026": ".",
  "\u20ac": "E",
};

function glyphIndex(char: string): number {
  const code = (LOOKALIKES[char] ?? char).codePointAt(0)!;
  if (code >= FONT_FIRST && code <= FONT_LAST) return code - FONT_FIRST;
  if (code >= LATIN_FIRST && code <= LATIN_LAST) return FONT_LAST - FONT_FIRST + 1 + (code - LATIN_FIRST);
  return "?".codePointAt(0)! - FONT_FIRST;
}

export function drawBitmapLine(canvas: RasterCanvas, line: string, x: number, y: number, fontSize: number, color: Rgba, alpha: number, bold: boolean): number {
  const bytes = glyphData();
  const advance = fontSize * 0.6;
  const cellW = fontSize * 0.1;
  const cellH = fontSize * 0.1;
  let cursor = x;
  for (const char of line) {
    const index = glyphIndex(char);
    if (char !== " ") {
      const offset = index * GLYPH_ROWS;
      for (let row = 0; row < GLYPH_ROWS; row += 1) {
        const bits = bytes[offset + row] ?? 0;
        if (bits === 0) continue;
        for (let col = 0; col < GLYPH_COLS; col += 1) {
          if ((bits & (1 << (GLYPH_COLS - 1 - col))) === 0) continue;
          const gx = cursor + col * cellW;
          const gy = y + row * cellH;
          canvas.fillRect(gx, gy, cellW, cellH, color, alpha);
          if (bold) canvas.fillRect(gx + cellW * 0.35, gy, cellW, cellH, color, alpha);
        }
      }
    }
    cursor += advance;
  }
  return cursor - x;
}

type TextLook = Pick<DesignNode, "fontSize" | "fontWeight" | "align" | "lineHeight" | "letterSpacing">;

/** Writes a text from a corner on, wrapped to a width. */
export function drawTextBlock(canvas: RasterCanvas, text: string, x: number, y: number, w: number, look: TextLook, color: Rgba, alpha: number): void {
  const { fontSize, fontWeight, align, lineHeight = DEFAULT_LINE_HEIGHT, letterSpacing = 0 } = look;
  const isBold = fontWeight >= 600;
  const lineBox = fontSize * lineHeight;
  const advance = fontSize * 0.6;
  for (const [index, line] of wrapText(text, Math.max(1, w), fontSize, fontWeight).entries()) {
    const lineWidth = line.length * advance + Math.max(0, line.length - 1) * letterSpacing;
    const left = align === "center" ? x + (w - lineWidth) / 2 : align === "right" ? x + w - lineWidth : x;
    const top = y + index * lineBox + (lineBox - fontSize) / 2;
    if (letterSpacing === 0) {
      drawBitmapLine(canvas, line, left, top, fontSize, color, alpha, isBold);
      continue;
    }
    let cursor = left;
    for (const char of line) cursor += drawBitmapLine(canvas, char, cursor, top, fontSize, color, alpha, isBold) + letterSpacing;
  }
}
