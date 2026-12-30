// Draws layers as pixels. Pictures and icons that are not loaded get a readable placeholder.

import { type DesignDoc, type DesignNode, textOfNode, clipsContent } from "../../core/design/model.ts";
import { type Rgba, parseCssColor } from "./raster-color.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import type { RasterCanvas } from "./raster-canvas.ts";
import type { Bounds } from "../../core/geometry/box.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import { drawTextBlock } from "./bitmap-font.ts";
import { icons } from "../../core/icons/icons.ts";
import { paintIcon } from "./raster-icon.ts";
import { imageOf } from "../../core/design/image-embed.ts";

function nodeColor(doc: DesignDoc, value: string | undefined): Rgba | null {
  if (!value) return null;
  const resolved = resolveColor(doc, value);
  if (resolved === "none") return null;
  const color = parseCssColor(resolved);
  return color[3] === 0 ? null : color;
}

export interface DrawContext {
  doc: DesignDoc;
  layout: Map<string, LayoutEntry>;
  canvas: RasterCanvas;
}

/** A layer with where it is on the picture and how visible it is. */
interface Drawn extends Bounds {
  node: DesignNode;
  radius: number;
  opacity: number;
}

const INK: Rgba = [26, 28, 34, 255];
const NO_PICTURE: Rgba = [228, 232, 236, 255];
const PICTURE_MARK: Rgba = [255, 255, 255, 200];

function drawShadow({ canvas, doc }: DrawContext, { node, x, y, w, h, radius, opacity }: Drawn): void {
  const color = node.shadow && nodeColor(doc, node.shadow.color);
  if (node.shadow && color) canvas.fillRoundedRect(x + node.shadow.x, y + node.shadow.y, w, h, radius, color, opacity);
}

function drawBox({ canvas, doc }: DrawContext, { node, x, y, w, h, radius, opacity }: Drawn, noFill: Rgba | null = null): void {
  const fill = nodeColor(doc, node.fill) ?? noFill;
  const border = node.border && nodeColor(doc, node.border.color);
  if (fill) canvas.fillRoundedRect(x, y, w, h, radius, fill, opacity);
  if (node.border && border) canvas.strokeRoundedRect(x, y, w, h, radius, node.border.width, border, opacity);
}

/** Marks where a picture is; what it shows is not drawn. */
function drawPictureMark({ canvas, doc }: DrawContext, { node, x, y, w, h, radius, opacity }: Drawn, width: number): void {
  if (imageOf(doc, node)) canvas.strokeRoundedRect(x + w * 0.15, y + h * 0.2, w * 0.7, h * 0.6, radius * 0.5, width, PICTURE_MARK, opacity * 0.8);
}

function drawImage(ctx: DrawContext, drawn: Drawn): void {
  drawShadow(ctx, drawn);
  drawBox(ctx, drawn, NO_PICTURE);
  drawPictureMark(ctx, drawn, Math.max(1, Math.min(drawn.w, drawn.h) * 0.02));
}

function drawRect(ctx: DrawContext, drawn: Drawn): void {
  const { node, x, y, w, h, radius, opacity } = drawn;
  drawShadow(ctx, drawn);
  drawBox(ctx, drawn);
  if (node.image === undefined) return;
  ctx.canvas.fillRoundedRect(x, y, w, h, radius, nodeColor(ctx.doc, node.fill) ?? NO_PICTURE, opacity);
  drawPictureMark(ctx, drawn, 1);
}

function drawEllipse({ canvas, doc }: DrawContext, { node, x, y, w, h, opacity }: Drawn): void {
  const fill = nodeColor(doc, node.fill);
  const border = node.border && nodeColor(doc, node.border.color);
  if (fill) canvas.fillEllipse(x + w / 2, y + h / 2, w / 2, h / 2, fill, opacity);
  if (node.border && border) canvas.strokeEllipse(x + w / 2, y + h / 2, w / 2, h / 2, node.border.width, border, opacity);
}

function drawText({ canvas, doc }: DrawContext, { node, x, y, w, opacity }: Drawn): void {
  drawTextBlock(canvas, textOfNode(node), x, y, w, node, nodeColor(doc, node.textColor) ?? INK, opacity);
}

function drawIcon({ canvas, doc }: DrawContext, { node, x, y, w, h, opacity }: Drawn): void {
  const color = nodeColor(doc, node.textColor) ?? INK;
  const glyph = node.icon ? icons.glyph(node.icon) : null;
  const picture = glyph && paintIcon(glyph, { x, y, w, h }, canvas, color);
  if (picture) {
    canvas.drawPicture(picture, opacity);
    return;
  }
  const size = Math.min(w, h);
  canvas.strokeRoundedRect(x + w * 0.12, y + h * 0.12, w * 0.76, h * 0.76, size * 0.18, Math.max(1.5, size * 0.08), color, opacity);
  canvas.fillEllipse(x + w / 2, y + h / 2, w * 0.14, h * 0.14, color, opacity);
}

const DRAW: Record<DesignNode["type"], (ctx: DrawContext, drawn: Drawn) => void> = {
  frame: (ctx, drawn) => {
    drawShadow(ctx, drawn);
    drawBox(ctx, drawn);
  },
  rect: drawRect,
  ellipse: drawEllipse,
  text: drawText,
  icon: drawIcon,
  image: drawImage,
};

const MAX_DEPTH = 80;

/** Draws a layer and everything in it, moved by `dx` and `dy` from its place on the canvas of the design. */
export function drawNode(ctx: DrawContext, node: DesignNode, dx: number, dy: number, depth = 0): void {
  const entry = ctx.layout.get(node.id);
  if (!entry || !node.visible || node.opacity <= 0 || depth > MAX_DEPTH) return;
  const { w, h } = entry;
  const box = { x: entry.x + dx, y: entry.y + dy, w, h };
  const radius = Math.min(node.radius, w / 2, h / 2);
  DRAW[node.type](ctx, { ...box, node, radius, opacity: Math.min(1, node.opacity) });

  const isClipped = node.type === "frame" && node.children.length > 0 && clipsContent(node);
  if (isClipped) ctx.canvas.pushClip({ ...box, rx: radius });
  for (const child of node.children) drawNode(ctx, child, dx, dy, depth + 1);
  if (isClipped) ctx.canvas.popClip();
}
