// A small, dependency-free rasterizer for mock exports: draws design nodes
// into an RGBA buffer and encodes a PNG. Shapes, borders, shadows, text with a
// compact bitmap font and frame clipping are covered; embedded pictures get a
// readable placeholder. Pure data in, PNG bytes out - used by the CLI and MCP.

import { deflateSync } from "node:zlib";
import { imageOf, resolveColor, textOfNode, type DesignDoc, type DesignNode } from "../core/model.ts";
import { clipsContent, type LayoutEntry } from "../core/layout.ts";
import { mockFramesFor, mockSheetLayout, wrapText, type MockFrameRef, type MockImageOptions } from "./export-image.ts";

const FONT_BASE64 =
  "AAAAAAAAAAAAAAAICAgICAAIAAAAFBQUAAAAAAAAAAoAHhQ+FAQAAAgcOhgMCioeCAAAMiw0CA4VJgAAABwUHBouJB4AAAAICAgAAAAAAAAABAgIGBgYCAgEAAgIBAQEBAQICAAIHAgEAAAAAAAAAAgIHggIAAAAAAAAAAAAAAgYEAAAAAAAHAAAAAAAAAAAAAAACAAAAAIEBAgIEBAAAAAcEjI6MhIcAAAADBwMDAwMHgAAABwSBgQIEB4AAAAcEgYMAhIcAAAABAwUFD4EBAAAABwQHAICEhwAAAAcEBwyEhIcAAAAHgQEDAgICAAAABwSFhwyMhwAAAAcFjISHgIcAAAAAAAIAAAACAAAAAAACAAAAAgIGAAABhwwHAYAAAAAAAA+AD4AAAAAAAAwDAIMMAAAAAAcMgYECAAIAAAAHBIuNjY+IBwAAAwMFBQeIiIAAAAcEhYcEhIeAAAAHBIwMDASHAAAABwWEhISFhwAAAAeEBAeEBAeAAAAHhAQHhAQEAAAABwSMDYyEh4AAAASEhIeEhISAAAAHggICAgIHgAAAA4GBgYGFBwAAAASFBgYFBYSAAAAEBAQEBAQHgAAADI2Pj4qIiIAAAASEhoaFhYWAAAAHBIyMjISHAAAABwSEhwQEBAAAAAcEjIyMhIcDAYAHhISHBQWEgAAABwSEAwCMhwAAAA+CAgICAgIAAAAMjIyMjISHAAAACIyEhQUDAgAAAAjIiouPhYWAAAAMhQMCBwWMgAAACIWHAwICAgAAAAeBgQIGBA+AAAADAgICAgICAgMABAQCAgEBAIAAAAcBAQEBAQEBBwADBwUEgAAAAAAAAAAAAAAAAAAPggEAAAAAAAAAAAAAAAcBh42HgAAABAQHBISEhwAAAAAAB4QMBAeAAAAAgIeFjIWHgAAAAAAHBI+EBwAAAAOCB4ICAgIAAAAAAAeFjIWHgIcABAQHBISEhIAAAAIABgICAgeAAAABAAcBAQEBAQ4ABAQFhwYFBYAAAAYCAgICAgOAAAAAAA+KioqKgAAAAAAHBISEhIAAAAAABwSMhIcAAAAAAAcEhISHBAQAAAAHhYyFh4CAgAAAB4YEBAQAAAAAAAcEBwCHAAAAAAIHBgYGAwAAAAAABISEhIeAAAAAAAyFhQcDAAAAAAAIio+NhYAAAAAABYcDBwSAAAAAAAyEhQMCAgQAAAAHgQIEB4AAAAOCAgIGAgICA4ACAgICAgICAgIABgICAwECAgIGAAAABgGAAAAAAAAAAAAAAAAAAAAAAAACAAICAgICAAACB44OB4MAAAAHBIQPBAQPgAAAAAAHhISHgAAAAAyFAweCB4IAAAACAgICAAICAgIABwQHBIWDAIcAAAUAAAAAAAAAAAAHCI8MDwiHAAAABwEHBwAAAAAAAAAABoUFBoAAAAAAAAAHgICAAAAAAAAAAAAAAAAAAAcIjw8NCIcAAAAPgAAAAAAAAAAAAwUDAAAAAAAAAAACAgeCAAeAAAADAQIHAAAAAAAAAwMBBwAAAAAAAwIAAAAAAAAAAAAAAAyMjIyPjAwAB48HAwMDAwMAAAAAAAIAAAAAAAAAAAAAAAAABAQAAgICBwAAAAAAAAcEhYcAAAAAAAAAAAUHh4UAAAAADA0FDoOFhIAAAA0NBA+ChIWAAAAMhQcOg4eEgAAAAAADAAIGBASHAAMDBQUHiIiAAAADAwUFB4iIgAAAAwMFBQeIiIAAAAMDBQUHiIiAAAADAwUFB4iIgAABAwMFBQeIiIAAAAOHBQWHCQmAAAAHBIwMDASHAwMAB4QEB4QEB4AAAAeEBAeEBAeAAAAHhAQHhAQHgAAAB4QEB4QEB4AAAAeCAgICAgeAAAAHggICAgIHgAAAB4ICAgICB4AAAAeCAgICAgeAAAAHBYSOhIWHAAAABISGhoWFhYAAAAcEjIyMhIcAAAAHBIyMjISHAAAABwSMjIyEhwAAAAcEjIyMhIcAAAAHBIyMjISHAAAAAAAFAwUAAAAAAAeFjY6OhI8AAAAMjIyMjISHAAAADIyMjIyEhwAAAAyMjIyMhIcAAAAMjIyMjISHAAAACIWHAwICAgAAAAQHBISEhwQAAAAHBY0NDYyPgAAGAgAHAYeNh4AAAQIABwGHjYeAAAIFAAcBh42HgAAGBQAHAYeNh4AAAAUABwGHjYeAAAUDAAcBh42HgAAAAAAPgo+KD4AAAAAAB4QMBAeDAwYCAAcEj4QHAAABAgAHBI+EBwAAAwUABwSPhAcAAAAFAAcEj4QHAAACAgAGAgICB4AAAQIABgICAgeAAAMFAAYCAgIHgAAABwAGAgICB4AAAAMHAYeMjIcAAAYFAAcEhISEgAAGAgAHBIyEhwAAAQIABwSMhIcAAAMFAAcEjISHAAAGBQAHBIyEhwAAAAUABwSMhIcAAAAAAgAHgAIAAAAAAAAHjY6MhwAABgIABISEhIeAAAECAASEhISHgAADBQAEhISEh4AAAAUABISEhIeAAAECAAyEhQMCAgQABAQHBISEhwQEAAUADISFAwICBA=";

type Rgba = [number, number, number, number];

const FONT_FIRST = 32;
const FONT_LAST = 126;
const LATIN_FIRST = 160;
const LATIN_LAST = 255;
const GLYPH_ROWS = 10;
const GLYPH_COLS = 6;

let fontBytes: Uint8Array | null = null;

function glyphData(): Uint8Array {
  if (!fontBytes) {
    const binary = globalThis.atob(FONT_BASE64);
    fontBytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) fontBytes[index] = binary.charCodeAt(index);
  }
  return fontBytes;
}

function glyphIndex(char: string): number {
  let code = char.codePointAt(0) ?? 63;
  if (char === "\u2013" || char === "\u2014") code = 45;
  else if (char === "\u2018" || char === "\u2019") code = 39;
  else if (char === "\u201c" || char === "\u201d") code = 34;
  else if (char === "\u2026") code = 46;
  else if (char === "\u20ac") code = 69;
  if (code >= FONT_FIRST && code <= FONT_LAST) return code - FONT_FIRST;
  if (code >= LATIN_FIRST && code <= LATIN_LAST) return FONT_LAST - FONT_FIRST + 1 + (code - LATIN_FIRST);
  return 63 - FONT_FIRST;
}

const NAMED_COLORS: Record<string, Rgba> = {
  white: [255, 255, 255, 255],
  black: [0, 0, 0, 255],
  transparent: [0, 0, 0, 0],
  red: [239, 68, 68, 255],
  green: [34, 197, 94, 255],
  blue: [59, 130, 246, 255],
  yellow: [234, 179, 8, 255],
  orange: [249, 115, 22, 255],
  gray: [107, 114, 128, 255],
  grey: [107, 114, 128, 255],
};

const colorCache = new Map<string, Rgba>();

export function parseCssColor(value: string): Rgba {
  const key = value.trim().toLowerCase();
  const cached = colorCache.get(key);
  if (cached) return cached;
  let color: Rgba | null = null;
  if (key === "none" || key === "transparent") color = [0, 0, 0, 0];
  else if (NAMED_COLORS[key]) color = NAMED_COLORS[key];
  else if (/^#[0-9a-f]{3,8}$/.test(key)) {
    const hex = key.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const [r, g, b, a] = [...hex].map((ch) => Number.parseInt(ch + ch, 16));
      color = [r, g, b, hex.length === 4 ? a : 255];
    } else if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) : 255;
      color = [r, g, b, a];
    }
  } else {
    const match = key.match(/^rgba?\(\s*([\d.]+%?)[,\s]+([\d.]+%?)[,\s]+([\d.]+%?)(?:[,\s/]+([\d.]+%?))?\s*\)$/);
    if (match) {
      const channel = (part: string): number => {
        const number = Number.parseFloat(part);
        return part.endsWith("%") ? Math.round((number / 100) * 255) : Math.round(number);
      };
      const alphaPart = match[4];
      let alpha = 255;
      if (alphaPart !== undefined) {
        const number = Number.parseFloat(alphaPart);
        alpha = alphaPart.endsWith("%") ? Math.round((number / 100) * 255) : Math.round(number * 255);
      }
      color = [channel(match[1]), channel(match[2]), channel(match[3]), Math.max(0, Math.min(255, alpha))];
    }
  }
  const result = color ?? [26, 28, 34, 255];
  colorCache.set(key, result);
  return result;
}

function nodeColor(doc: DesignDoc, value: string | undefined): Rgba | null {
  if (!value) return null;
  const resolved = resolveColor(doc, value);
  if (resolved === "none") return null;
  const color = parseCssColor(resolved);
  return color[3] === 0 ? null : color;
}

interface ClipRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

function insideRounded(px: number, py: number, x: number, y: number, w: number, h: number, rx: number): boolean {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const r = Math.max(0, Math.min(rx, w / 2, h / 2));
  if (r <= 0) return true;
  const dx = px < x + r ? x + r - px : px > x + w - r ? px - (x + w - r) : 0;
  const dy = py < y + r ? y + r - py : py > y + h - r ? py - (y + h - r) : 0;
  return dx * dx + dy * dy <= r * r;
}

class RasterCanvas {
  readonly data: Uint8ClampedArray;
  private readonly clips: ClipRect[] = [];

  constructor(
    readonly width: number,
    readonly height: number,
    background: Rgba,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      this.data[index * 4] = background[0];
      this.data[index * 4 + 1] = background[1];
      this.data[index * 4 + 2] = background[2];
      this.data[index * 4 + 3] = background[3];
    }
  }

  pushClip(rect: ClipRect): void {
    this.clips.push(rect);
  }

  popClip(): void {
    this.clips.pop();
  }

  private clipped(px: number, py: number): boolean {
    for (const clip of this.clips) {
      if (!insideRounded(px, py, clip.x, clip.y, clip.w, clip.h, clip.rx)) return false;
    }
    return true;
  }

  private blend(ix: number, iy: number, color: Rgba, coverage: number): void {
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    if (coverage <= 0) return;
    const px = ix + 0.5;
    const py = iy + 0.5;
    if (!this.clipped(px, py)) return;
    const sourceAlpha = (color[3] / 255) * Math.max(0, Math.min(1, coverage));
    if (sourceAlpha <= 0) return;
    const offset = (iy * this.width + ix) * 4;
    const destAlpha = this.data[offset + 3] / 255;
    const outAlpha = sourceAlpha + destAlpha * (1 - sourceAlpha);
    if (outAlpha <= 0) return;
    for (let channel = 0; channel < 3; channel += 1) {
      const src = color[channel];
      const dst = this.data[offset + channel];
      this.data[offset + channel] = Math.round((src * sourceAlpha + dst * destAlpha * (1 - sourceAlpha)) / outAlpha);
    }
    this.data[offset + 3] = Math.round(outAlpha * 255);
  }

  fillRect(x: number, y: number, w: number, h: number, color: Rgba, alpha = 1): void {
    if (w <= 0 || h <= 0 || alpha <= 0 || color[3] === 0) return;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let iy = y0; iy < y1; iy += 1) {
      const overlapY = Math.min(y + h, iy + 1) - Math.max(y, iy);
      if (overlapY <= 0) continue;
      for (let ix = x0; ix < x1; ix += 1) {
        const overlapX = Math.min(x + w, ix + 1) - Math.max(x, ix);
        if (overlapX <= 0) continue;
        this.blend(ix, iy, color, alpha * overlapX * overlapY);
      }
    }
  }

  fillRoundedRect(x: number, y: number, w: number, h: number, rx: number, color: Rgba, alpha = 1): void {
    if (w <= 0 || h <= 0 || alpha <= 0 || color[3] === 0) return;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let iy = y0; iy < y1; iy += 1) {
      for (let ix = x0; ix < x1; ix += 1) {
        if (insideRounded(ix + 0.5, iy + 0.5, x, y, w, h, rx)) this.blend(ix, iy, color, alpha);
      }
    }
  }

  strokeRoundedRect(x: number, y: number, w: number, h: number, rx: number, width: number, color: Rgba, alpha = 1): void {
    if (w <= 0 || h <= 0 || width <= 0 || alpha <= 0 || color[3] === 0) return;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    const innerW = w - width * 2;
    const innerH = h - width * 2;
    const innerR = Math.max(0, rx - width);
    for (let iy = y0; iy < y1; iy += 1) {
      for (let ix = x0; ix < x1; ix += 1) {
        const px = ix + 0.5;
        const py = iy + 0.5;
        if (!insideRounded(px, py, x, y, w, h, rx)) continue;
        if (innerW > 0 && innerH > 0 && insideRounded(px, py, x + width, y + width, innerW, innerH, innerR)) continue;
        this.blend(ix, iy, color, alpha);
      }
    }
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: Rgba, alpha = 1): void {
    if (rx <= 0 || ry <= 0 || alpha <= 0 || color[3] === 0) return;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const x1 = Math.min(this.width, Math.ceil(cx + rx));
    const y1 = Math.min(this.height, Math.ceil(cy + ry));
    for (let iy = y0; iy < y1; iy += 1) {
      for (let ix = x0; ix < x1; ix += 1) {
        const dx = (ix + 0.5 - cx) / rx;
        const dy = (iy + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.blend(ix, iy, color, alpha);
      }
    }
  }

  strokeEllipse(cx: number, cy: number, rx: number, ry: number, width: number, color: Rgba, alpha = 1): void {
    if (rx <= 0 || ry <= 0 || width <= 0 || alpha <= 0 || color[3] === 0) return;
    const innerRx = rx - width;
    const innerRy = ry - width;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const x1 = Math.min(this.width, Math.ceil(cx + rx));
    const y1 = Math.min(this.height, Math.ceil(cx + ry));
    for (let iy = y0; iy < y1; iy += 1) {
      for (let ix = x0; ix < x1; ix += 1) {
        const nx = (ix + 0.5 - cx) / rx;
        const ny = (iy + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        if (innerRx > 0 && innerRy > 0) {
          const ixNorm = (ix + 0.5 - cx) / innerRx;
          const iyNorm = (iy + 0.5 - cy) / innerRy;
          if (ixNorm * ixNorm + iyNorm * iyNorm <= 1) continue;
        }
        this.blend(ix, iy, color, alpha);
      }
    }
  }
}

function drawBitmapLine(canvas: RasterCanvas, line: string, x: number, y: number, fontSize: number, color: Rgba, alpha: number, bold: boolean): number {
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

function drawTextBlock(
  canvas: RasterCanvas,
  text: string,
  x: number,
  y: number,
  w: number,
  fontSize: number,
  fontWeight: number,
  color: Rgba,
  align: "left" | "center" | "right",
  alpha: number,
  lineHeight = 1.3,
  letterSpacing = 0,
): void {
  const lines = wrapText(text, Math.max(1, w), fontSize, fontWeight);
  const lineBox = fontSize * lineHeight;
  const advance = fontSize * 0.6;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const lineWidth = line.length * advance + Math.max(0, line.length - 1) * letterSpacing;
    let startX = x;
    if (align === "center") startX = x + (w - lineWidth) / 2;
    else if (align === "right") startX = x + w - lineWidth;
    const top = y + index * lineBox + (lineBox - fontSize) / 2;
    if (letterSpacing === 0) drawBitmapLine(canvas, line, startX, top, fontSize, color, alpha, fontWeight >= 600);
    else {
      let cursor = startX;
      for (const char of line) {
        cursor += drawBitmapLine(canvas, char, cursor, top, fontSize, color, alpha, fontWeight >= 600) + letterSpacing;
      }
    }
  }
}

interface DrawContext {
  doc: DesignDoc;
  layout: Map<string, LayoutEntry>;
  canvas: RasterCanvas;
}

function drawNode(ctx: DrawContext, node: DesignNode, dx: number, dy: number, depth: number): void {
  if (!node.visible || node.opacity <= 0 || depth > 80) return;
  const entry = ctx.layout.get(node.id);
  if (!entry) return;
  const { canvas, doc } = ctx;
  const x = entry.x + dx;
  const y = entry.y + dy;
  const w = entry.w;
  const h = entry.h;
  const rx = Math.min(node.radius, w / 2, h / 2);
  const fill = nodeColor(doc, node.fill);
  const borderColor = node.border ? nodeColor(doc, node.border.color) : null;
  const opacity = Math.max(0, Math.min(1, node.opacity));
  if (node.shadow && (node.type === "frame" || node.type === "rect" || node.type === "image")) {
    const shadow = nodeColor(doc, node.shadow.color);
    if (shadow) canvas.fillRoundedRect(x + node.shadow.x, y + node.shadow.y, w, h, rx, shadow, opacity);
  }

  if (node.type === "ellipse") {
    if (fill) canvas.fillEllipse(x + w / 2, y + h / 2, w / 2, h / 2, fill, opacity);
    if (borderColor && node.border) canvas.strokeEllipse(x + w / 2, y + h / 2, w / 2, h / 2, node.border.width, borderColor, opacity);
  } else if (node.type === "text") {
    const color = nodeColor(doc, node.textColor) ?? [26, 28, 34, 255];
    drawTextBlock(
      canvas,
      textOfNode(node),
      x,
      y,
      w,
      node.fontSize,
      node.fontWeight,
      color,
      node.align,
      opacity,
      node.lineHeight ?? 1.3,
      node.letterSpacing ?? 0,
    );
  } else if (node.type === "icon") {
    const color = nodeColor(doc, node.textColor) ?? [26, 28, 34, 255];
    canvas.strokeRoundedRect(x + w * 0.12, y + h * 0.12, w * 0.76, h * 0.76, Math.min(w, h) * 0.18, Math.max(1.5, Math.min(w, h) * 0.08), color, opacity);
    canvas.fillEllipse(x + w / 2, y + h / 2, w * 0.14, h * 0.14, color, opacity);
  } else if (node.type === "image") {
    const fallback = fill ?? [228, 232, 236, 255];
    canvas.fillRoundedRect(x, y, w, h, rx, fallback, opacity);
    if (borderColor && node.border) canvas.strokeRoundedRect(x, y, w, h, rx, node.border.width, borderColor, opacity);
    if (imageOf(doc, node)) {
      canvas.strokeRoundedRect(x + w * 0.15, y + h * 0.2, w * 0.7, h * 0.6, rx * 0.5, Math.max(1, Math.min(w, h) * 0.02), [255, 255, 255, 200], opacity * 0.8);
    }
  } else {
    if (fill) canvas.fillRoundedRect(x, y, w, h, rx, fill, opacity);
    if (borderColor && node.border) canvas.strokeRoundedRect(x, y, w, h, rx, node.border.width, borderColor, opacity);
    if (node.image !== undefined && node.type !== "frame") {
      const fallback = fill ?? [228, 232, 236, 255];
      canvas.fillRoundedRect(x, y, w, h, rx, fallback, opacity);
      if (imageOf(doc, node)) canvas.strokeRoundedRect(x + w * 0.15, y + h * 0.2, w * 0.7, h * 0.6, rx * 0.5, 1, [255, 255, 255, 200], opacity * 0.8);
    }
  }

  if (node.children.length === 0) return;
  if (node.type === "frame" && clipsContent(node)) {
    canvas.pushClip({ x, y, w, h, rx });
    for (const child of node.children) drawNode(ctx, child, dx, dy, depth + 1);
    canvas.popClip();
  } else {
    for (const child of node.children) drawNode(ctx, child, dx, dy, depth + 1);
  }
}

function scaleRgba(source: Uint8ClampedArray, width: number, height: number, scale: number): Uint8ClampedArray {
  if (scale === 1) return source;
  const outWidth = width * scale;
  const outHeight = height * scale;
  const output = new Uint8ClampedArray(outWidth * outHeight * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const target = ((y * scale + sy) * outWidth + (x * scale + sx)) * 4;
          output[target] = source[offset];
          output[target + 1] = source[offset + 1];
          output[target + 2] = source[offset + 2];
          output[target + 3] = source[offset + 3];
        }
      }
    }
  }
  return output;
}

let crcTable: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
      let value = index;
      for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
      crcTable[index] = value >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const length = data.length;
  const body = new Uint8Array(4 + type.length + length);
  const view = new DataView(body.buffer);
  view.setUint32(0, length);
  for (let index = 0; index < 4; index += 1) body[4 + index] = type.charCodeAt(index);
  body.set(data, 8);
  const crcInput = body.subarray(4);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(crcInput));
  return concat([body, crc]);
}

export function encodePng(width: number, height: number, rgba: Uint8ClampedArray): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const compressed = deflateSync(raw, { level: 9 });
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, width);
  headerView.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  return concat([signature, pngChunk("IHDR", header), pngChunk("IDAT", compressed), pngChunk("IEND", new Uint8Array())]);
}

export interface RenderPngOptions extends MockImageOptions {
  /** Integer output scale, 1 to 4 (default 1). */
  scale?: number;
}

export interface RenderPngResult {
  png: Uint8Array;
  width: number;
  height: number;
  /** Frames that were found and drawn. */
  frameCount: number;
}

/** Renders frames as a PNG sheet, using the same layout as renderMockImage. */
export function renderMockPng(doc: DesignDoc, frames: MockFrameRef[], options: RenderPngOptions = {}): RenderPngResult {
  const sheet = mockSheetLayout(doc, frames, options);
  const scale = Math.max(1, Math.min(4, Math.round(options.scale ?? 1)));
  const outWidth = sheet.width * scale;
  const outHeight = sheet.height * scale;
  if (outWidth * outHeight > 50_000_000) throw new Error(`the image would be ${outWidth}×${outHeight} px, too large to render`);
  const canvas = new RasterCanvas(sheet.width, sheet.height, parseCssColor(sheet.background));
  const ctx: DrawContext = { doc, layout: sheet.layout, canvas };
  const titleColor = parseCssColor(sheet.titleColor);
  let cursor = sheet.padding;
  for (const column of sheet.columns) {
    if (column.title) {
      drawBitmapLine(canvas, column.title, cursor, sheet.padding + sheet.titleFontSize * 0.15, sheet.titleFontSize, titleColor, 1, true);
    }
    const dx = cursor - column.entry.x;
    const dy = sheet.padding + column.titleHeight - column.entry.y;
    drawNode(ctx, column.entry.node, dx, dy, 0);
    cursor += column.width + sheet.gap;
  }
  const scaled = scaleRgba(canvas.data, sheet.width, sheet.height, scale);
  const png = encodePng(outWidth, outHeight, scaled);
  return { png, width: outWidth, height: outHeight, frameCount: sheet.columns.length };
}

export interface RenderScreenPngOptions extends RenderPngOptions {
  screen?: string;
  state?: string;
  titles?: boolean;
}

/** Renders one screen/state (or the sheet of all) as PNG with clean defaults. */
export function renderScreenPng(doc: DesignDoc, options: RenderScreenPngOptions = {}): RenderPngResult {
  const frames = mockFramesFor(doc, { screen: options.screen, state: options.state, titles: options.titles ?? false }, false);
  const single = Boolean(options.screen || options.state);
  return renderMockPng(doc, frames, {
    ...options,
    padding: options.padding ?? 0,
    gap: options.gap ?? (single ? 0 : 24),
  });
}

export function base64Png(png: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < png.length; offset += chunk) {
    binary += String.fromCharCode(...png.subarray(offset, offset + chunk));
  }
  return globalThis.btoa(binary);
}
