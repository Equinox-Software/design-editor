// The look of a layer apart from its place: colors, corners, shadows, picture
// and font. A property that is not part of `Paint` keeps its old value on screen.

import type { Dressed, Shadow } from "../../core/components/looks.ts";
import { type DesignDoc, type DesignNode, clipsContent } from "../../core/design/model.ts";
import { resolveColor } from "../../core/design/tokens.ts";

export type ColorResolver = (value: string) => string;

/** Remembers the colors it resolved, for the length of one render. */
export function createColorResolver(doc: DesignDoc): ColorResolver {
  const cache = new Map<string, string>();
  return (value) => {
    let resolved = cache.get(value);
    if (resolved === undefined) {
      resolved = resolveColor(doc, value);
      cache.set(value, resolved);
    }
    return resolved;
  };
}

interface FontPaint {
  size: number;
  weight: number;
  family: string;
  lineHeight: number;
  letterSpacing: number;
  align: string;
  uppercase: boolean;
}

export interface Paint {
  /** The color of a text or an icon, the fill of everything else. */
  color: string;
  radius: number;
  opacity: number;
  border: string;
  shadow: string;
  clip: boolean;
  image: string | null;
  imagePlace: string;
  /** Only of a text. */
  font: FontPaint | null;
}

export const hasInk = (node: DesignNode): boolean => node.type === "text" || node.type === "icon";

function imagePlaceOf(node: DesignNode): string {
  if (node.image === undefined) return "";
  const { imageCrop: crop, imageFocus: focus } = node;
  if (crop) return `c|${crop.x},${crop.y},${crop.w},${crop.h}`;
  return `f|${node.imageFit ?? "contain"}|${focus ? `${focus.x},${focus.y}` : ""}`;
}

const borderOf = ({ border }: DesignNode, resolve: ColorResolver): string => (border ? `${border.width}|${resolve(border.color)}` : "");

function shadowOf({ node, shadow }: Dressed, resolve: ColorResolver): string {
  if (shadow.length === 0 && !node.shadow) return "";
  const drops = node.shadow ? [...shadow, node.shadow] : shadow;
  return drops.map((drop) => `${"x" in drop ? Number(drop.x) : 0}|${drop.y}|${drop.blur}|${drop.spread}|${resolve(drop.color)}`).join(";");
}

const colorOf = (node: DesignNode, resolve: ColorResolver): string => resolve(hasInk(node) ? node.textColor : node.fill);
const isClipped = (node: DesignNode): boolean => node.type === "frame" && clipsContent(node);

const fontOf = ({ node, font, uppercase }: Dressed): FontPaint => ({
  size: node.fontSize,
  weight: node.fontWeight,
  family: node.fontFamily ?? font,
  lineHeight: node.lineHeight ?? 1.3,
  letterSpacing: node.letterSpacing ?? 0,
  align: node.align,
  uppercase,
});

export function paintOf(dressed: Dressed, image: string | null, resolve: ColorResolver): Paint {
  const { node } = dressed;
  return {
    color: colorOf(node, resolve),
    radius: node.radius,
    opacity: node.opacity,
    border: borderOf(node, resolve),
    shadow: shadowOf(dressed, resolve),
    clip: isClipped(node),
    image,
    imagePlace: imagePlaceOf(node),
    font: node.type === "text" ? fontOf(dressed) : null,
  };
}

const isFont = (paint: FontPaint, { node, font, uppercase }: Dressed): boolean =>
  paint.size === node.fontSize &&
  paint.weight === node.fontWeight &&
  paint.family === (node.fontFamily ?? font) &&
  paint.lineHeight === (node.lineHeight ?? 1.3) &&
  paint.letterSpacing === (node.letterSpacing ?? 0) &&
  paint.align === node.align &&
  paint.uppercase === uppercase;

/** Whether `paintOf` would give the same again. Asked for every layer on every render, so it makes no objects. */
export function isPaintOf(paint: Paint, dressed: Dressed, image: string | null, resolve: ColorResolver): boolean {
  const { node } = dressed;
  return (
    paint.color === colorOf(node, resolve) &&
    paint.radius === node.radius &&
    paint.opacity === node.opacity &&
    paint.image === image &&
    paint.clip === isClipped(node) &&
    paint.border === borderOf(node, resolve) &&
    paint.shadow === shadowOf(dressed, resolve) &&
    paint.imagePlace === imagePlaceOf(node) &&
    (paint.font === null || isFont(paint.font, dressed))
  );
}

const percent = (part: number): string => `${Math.max(0, Math.min(1, part)) * 100}%`;

function applyImage(style: CSSStyleDeclaration, node: DesignNode, image: string): void {
  style.backgroundImage = `url("${image}")`;
  style.backgroundRepeat = "no-repeat";
  if (node.imageCrop) {
    const { x, y, w, h } = node.imageCrop;
    style.backgroundSize = `${100 / Math.max(0.01, w)}% ${100 / Math.max(0.01, h)}%`;
    style.backgroundPosition = `${percent(w >= 1 ? 0 : x / (1 - w))} ${percent(h >= 1 ? 0 : y / (1 - h))}`;
    return;
  }
  const fit = node.imageFit ?? "contain";
  const focus = node.imageFocus ?? { x: 0.5, y: 0.5 };
  style.backgroundSize = fit === "fill" ? "100% 100%" : fit;
  style.backgroundPosition = `${percent(focus.x)} ${percent(focus.y)}`;
}

/** Paints a box; `losesImage` when it showed a picture that is gone. */
export function applyBoxPaint(
  style: CSSStyleDeclaration,
  node: DesignNode,
  resolve: ColorResolver,
  image: string | null,
  losesImage: boolean,
  lookShadow: Shadow[] = [],
): void {
  style.borderRadius = node.type === "ellipse" ? "50%" : `${node.radius}px`;
  style.opacity = String(node.opacity);
  if (node.type !== "text") {
    const fill = resolve(node.fill);
    style.background = fill === "none" ? "transparent" : fill;
  }
  if (image) applyImage(style, node, image);
  else if (losesImage) style.backgroundImage = "";
  const line = node.border ? [`inset 0 0 0 ${node.border.width}px ${resolve(node.border.color)}`] : [];
  const drops = [...lookShadow.map((drop) => ({ x: 0, ...drop })), ...(node.shadow ? [node.shadow] : [])];
  style.boxShadow = [...line, ...drops.map(({ x, y, blur, spread, color }) => `${x}px ${y}px ${blur}px ${spread}px ${resolve(color)}`)].join(", ");
}

export function applyInk(style: CSSStyleDeclaration, { color, font }: Paint): void {
  if (font) {
    style.fontSize = `${font.size}px`;
    style.fontWeight = String(font.weight);
    style.fontFamily = font.family;
    style.textTransform = font.uppercase ? "uppercase" : "";
    style.lineHeight = String(font.lineHeight);
    style.letterSpacing = font.letterSpacing ? `${font.letterSpacing}px` : "";
    style.textAlign = font.align;
  }
  style.color = color;
}
