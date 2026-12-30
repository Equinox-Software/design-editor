// Draws layers as SVG.

import { type Dressed, dressNode, type Inherited } from "../../core/components/looks.ts";
import { imageOf } from "../../core/design/image-embed.ts";
import { type BoxShadow, clipsContent, type DesignNode } from "../../core/design/model.ts";
import { resolveColor } from "../../core/design/tokens.ts";
import type { Bounds } from "../../core/geometry/box.ts";
import { icons } from "../../core/icons/icons.ts";
import { colorOf, define, type RenderContext } from "./render-context.ts";
import { renderText } from "./svg-text.ts";
import { escapeXml, fmt } from "./xml.ts";

const sizeAttributes = ({ w, h }: Pick<Bounds, "w" | "h">): string => `width="${fmt(w)}" height="${fmt(h)}"`;
const boxAttributes = (box: Bounds): string => `x="${fmt(box.x)}" y="${fmt(box.y)}" ${sizeAttributes(box)}`;

function renderIcon(node: DesignNode, box: Bounds, ctx: RenderContext): string {
  const glyph = node.icon ? icons.glyph(node.icon) : null;
  if (!glyph) return "";
  return `<svg ${boxAttributes(box)} viewBox="0 0 ${glyph.width} ${glyph.height}" preserveAspectRatio="xMidYMid meet" fill="currentColor" color="${colorOf(ctx, node.textColor)}">${glyph.body}</svg>`;
}

/** Filters take a color and its opacity apart. */
function splitColor(color: string): { rgb: string; alpha: number } {
  const hex = color.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (hex) return { rgb: `#${hex[1]}`, alpha: hex[2] ? Number.parseInt(hex[2], 16) / 255 : 1 };
  const rgba = color.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
  if (rgba) return { rgb: `rgb(${rgba[1]}, ${rgba[2]}, ${rgba[3]})`, alpha: rgba[4] === undefined ? 1 : Number(rgba[4]) };
  return { rgb: "#000000", alpha: 1 };
}

function dropShadow(ctx: RenderContext, { x, y, blur, color }: BoxShadow): string {
  const { rgb, alpha } = splitColor(resolveColor(ctx.doc, color));
  return `<feDropShadow dx="${fmt(x)}" dy="${fmt(y)}" stdDeviation="${fmt(Math.max(0, blur / 2))}" flood-color="${escapeXml(rgb)}" flood-opacity="${fmt(Math.max(0, Math.min(1, alpha)))}"/>`;
}

function shadowFilter(ctx: RenderContext, { node, shadow }: Dressed): string {
  const shadows = [...shadow.map((drop) => ({ x: 0, ...drop })), ...(node.shadow ? [node.shadow] : [])];
  if (shadows.length === 0) return "";
  const drops = shadows.map((drop) => dropShadow(ctx, drop)).join("");
  return ` filter="${define(ctx, "shadow", (id) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB">${drops}</filter>`)}"`;
}

function renderImage({ imageCrop: crop, imageFit, imageFocus }: DesignNode, image: string, box: Bounds, ctx: RenderContext): string {
  if (crop) {
    const clip = define(ctx, "clip", (id) => `<clipPath id="${id}"><rect ${boxAttributes(box)}/></clipPath>`);
    const w = box.w / Math.max(0.001, crop.w);
    const h = box.h / Math.max(0.001, crop.h);
    const whole = { x: box.x - crop.x * w, y: box.y - crop.y * h, w, h };
    return `<g clip-path="${clip}"><image ${boxAttributes(whole)} preserveAspectRatio="none" href="${image}"/></g>`;
  }
  const part = (share = 0.5): string => (share < 0.34 ? "Min" : share > 0.66 ? "Max" : "Mid");
  const focus = `x${part(imageFocus?.x)}Y${part(imageFocus?.y)}`;
  const aspect = imageFit === "fill" ? "none" : `${focus} ${imageFit === "cover" ? "slice" : "meet"}`;
  return `<image ${boxAttributes(box)} preserveAspectRatio="${aspect}" href="${image}"/>`;
}

/** Stands for a picture that is not chosen yet. */
function renderNoImage({ x, y, w, h }: Bounds): string {
  const size = Math.max(11, Math.min(14, w / 12, h / 8));
  return `<text x="${fmt(x + w / 2)}" y="${fmt(y + h / 2 + size * 0.35)}" font-size="${fmt(size)}" font-weight="500" fill="#8A8F9A" text-anchor="middle">Image</text>`;
}

/** Fill, border and shadow of a layer. A border lies inside its box, an SVG stroke on the line. */
function renderShape(node: DesignNode, { x, y, w, h }: Bounds, shadow: string, ctx: RenderContext): string {
  const inset = (node.border?.width ?? 0) / 2;
  const stroke = node.border ? ` stroke="${colorOf(ctx, node.border.color)}" stroke-width="${fmt(node.border.width)}"` : "";
  const look = `fill="${colorOf(ctx, node.fill)}"${stroke}${shadow}`;
  if (node.type === "ellipse")
    return `<ellipse cx="${fmt(x + w / 2)}" cy="${fmt(y + h / 2)}" rx="${fmt(Math.max(0, w / 2 - inset))}" ry="${fmt(Math.max(0, h / 2 - inset))}" ${look}/>`;
  const inner = { x: x + inset, y: y + inset, w: Math.max(0, w - 2 * inset), h: Math.max(0, h - 2 * inset) };
  return `<rect ${boxAttributes(inner)} rx="${fmt(Math.max(0, cornerOf(node, { w, h }) - inset))}" ${look}/>`;
}

const cornerOf = (node: DesignNode, { w, h }: Pick<Bounds, "w" | "h">): number => Math.min(node.radius, w / 2, h / 2);

/** What a layer shows itself, without its children. */
function renderSelf(dressed: Dressed, box: Bounds, ctx: RenderContext): string {
  const { node } = dressed;
  const shadow = shadowFilter(ctx, dressed);
  if (node.type === "text") return renderText(dressed, box.x, box.y, box.w, ctx);
  if (node.type === "icon") return renderIcon(node, box, ctx);
  if (node.type === "frame" || node.type === "ellipse") return renderShape(node, box, shadow, ctx);
  const image = imageOf(ctx.doc, node);
  const isBoxSeen = resolveColor(ctx.doc, node.fill) !== "none" || node.border !== null || !image;
  const picture = image ? renderImage(node, image, box, ctx) : node.type === "image" ? renderNoImage(box) : "";
  return `${isBoxSeen ? renderShape(node, box, shadow, ctx) : ""}${picture}`;
}

/** Draws a layer and everything in it; `ox` and `oy` are where its parent starts on the canvas. */
export function renderNode(layer: DesignNode, ctx: RenderContext, ox: number, oy: number, outerStyle?: Inherited): string {
  const entry = layer.visible ? ctx.layout.get(layer.id) : undefined;
  if (!entry) return "";
  const dressed = dressNode(ctx.doc, layer, entry.parentId === null, ctx.look, outerStyle);
  const { node } = dressed;
  const box = { x: entry.x - ox, y: entry.y - oy, w: entry.w, h: entry.h };
  const self = renderSelf(dressed, box, ctx);
  const inside = node.children.map((child) => renderNode(child, ctx, entry.x, entry.y, dressed.inherited)).join("");
  const isClipped = inside !== "" && node.type === "frame" && clipsContent(node);
  const clip = isClipped
    ? ` clip-path="${define(ctx, "clip", (id) => `<clipPath id="${id}"><rect ${sizeAttributes(box)} rx="${fmt(cornerOf(node, box))}"/></clipPath>`)}"`
    : "";
  const children = inside === "" ? "" : `<g transform="translate(${fmt(box.x)}, ${fmt(box.y)})"${clip}>${inside}</g>`;
  const opacity = node.opacity < 1 ? ` opacity="${fmt(node.opacity)}"` : "";
  return self || children ? `<g${opacity}>${self}${children}</g>` : "";
}
