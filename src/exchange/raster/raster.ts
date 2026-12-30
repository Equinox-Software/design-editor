// Renders mocks as PNG files, for the command line and MCP: shapes, borders, shadows,
// text, icons and clipping, but only a placeholder for embedded pictures.

import type { DesignDoc } from "../../core/design/model.ts";

import { parseCssColor } from "./raster-color.ts";
import { mockFramesFor, mockSheetLayout, type MockFrameRef, type MockImageOptions } from "../image/mock-sheet.ts";
import { RasterCanvas } from "./raster-canvas.ts";
import { type DrawContext, drawNode } from "./raster-node.ts";
import { drawBitmapLine } from "./bitmap-font.ts";
import { encodePng } from "./png.ts";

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
    drawNode(ctx, column.entry.node, dx, dy);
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
