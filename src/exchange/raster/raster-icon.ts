// Draws an icon, which is a piece of SVG, into pixels. Shapes, groups, copies,
// transforms, fills, strokes and opacity are covered. Icons with gradients,
// masks, clip paths or dashes are not drawn at all rather than drawn wrong.

import { multiply, parseTransform, transformPoint, type Affine } from "./affine.ts";
import { fillCoverage } from "./fill-coverage.ts";
import { pathContours } from "./path-contours.ts";
import { parseCssColor, type Rgba } from "./raster-color.ts";
import { strokeOutline } from "./stroke-outline.ts";
import { parseXml, styleMap, type XmlNode } from "../image/xml.ts";
import type { IconGlyph } from "../../core/icons/icon-set.ts";

export interface IconPicture {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Red, green and blue (0 to 255) multiplied by alpha, and alpha (0 to 1). */
  pixels: Float32Array;
}

type Style = Record<string, string>;

/** What an element takes over from the group around it, and its value without one. */
const INHERITED: Style = {
  color: "currentColor",
  fill: "currentColor",
  "fill-opacity": "1",
  "fill-rule": "nonzero",
  stroke: "none",
  "stroke-opacity": "1",
  "stroke-width": "1",
  "stroke-linecap": "butt",
  "stroke-linejoin": "miter",
  "stroke-miterlimit": "4",
  "stroke-dasharray": "none",
};
const UNSUPPORTED = ["mask", "clip-path", "filter", "transform-origin"];
const DEFINITIONS = new Set(["defs", "title", "mask", "clipPath", "linearGradient", "radialGradient"]);
const MAX_DEPTH = 16;
/** How far, in pixels, a line may be away from the curve it stands for. */
const TOLERANCE = 0.02;

const numberOf = (value: string | undefined, fallback = 0): number => (value === undefined ? fallback : Number(value.trim().replace(/px$/, "")));

/** Path data for a shape, or null for an element that is none. Lengths that are no numbers end up as NaN, which no path can have. */
function shapeData({ tag, attrs }: XmlNode): string | null {
  const read = (name: string): number => numberOf(attrs[name]);
  switch (tag) {
    case "path":
      return attrs.d ?? "";
    case "line":
      return `M${read("x1")} ${read("y1")}L${read("x2")} ${read("y2")}`;
    case "polyline":
    case "polygon":
      return attrs.points?.trim() ? `M${attrs.points}${tag === "polygon" ? "Z" : ""}` : "";
    case "circle":
    case "ellipse": {
      const rx = read(tag === "circle" ? "r" : "rx");
      const ry = read(tag === "circle" ? "r" : "ry");
      if (rx <= 0 || ry <= 0) return "";
      return `M${read("cx") + rx} ${read("cy")}a${rx} ${ry} 0 1 1 ${-2 * rx} 0a${rx} ${ry} 0 1 1 ${2 * rx} 0Z`;
    }
    case "rect": {
      const w = read("width");
      const h = read("height");
      if (w <= 0 || h <= 0) return "";
      const rx = Math.min(numberOf(attrs.rx ?? attrs.ry), w / 2);
      const ry = Math.min(numberOf(attrs.ry ?? attrs.rx), h / 2);
      const corner = (x: number, y: number): string => `a${rx} ${ry} 0 0 1 ${x} ${y}`;
      const top = `M${read("x") + rx} ${read("y")}h${w - 2 * rx}${corner(rx, ry)}v${h - 2 * ry}${corner(-rx, ry)}`;
      return `${top}h${2 * rx - w}${corner(-rx, -ry)}v${2 * ry - h}${corner(rx, -ry)}Z`;
    }
    default:
      return null;
  }
}

const elementsOf = (node: XmlNode): XmlNode[] => node.children.filter((child) => typeof child !== "string");

function findById(node: XmlNode, id: string): XmlNode | null {
  if (node.attrs.id === id) return node;
  for (const child of elementsOf(node)) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
}

/** Puts one premultiplied pixel over another. */
function putOver(pixels: Float32Array, offset: number, red: number, green: number, blue: number, alpha: number): void {
  const rest = 1 - alpha;
  pixels[offset] = red + pixels[offset] * rest;
  pixels[offset + 1] = green + pixels[offset + 1] * rest;
  pixels[offset + 2] = blue + pixels[offset + 2] * rest;
  pixels[offset + 3] = alpha + pixels[offset + 3] * rest;
}

class IconPainter {
  constructor(
    private readonly root: XmlNode,
    private readonly width: number,
    private readonly height: number,
    private readonly color: Rgba,
  ) {}

  /** Draws an element with everything in it. False when a part of it is not supported. */
  draw(node: XmlNode, matrix: Affine, inherited: Style, target: Float32Array, depth = 0): boolean {
    if (DEFINITIONS.has(node.tag)) return true;
    const own: Style = { ...node.attrs, ...styleMap(node.attrs) };
    if (own.display === "none") return true;
    if (depth > MAX_DEPTH || UNSUPPORTED.some((name) => own[name] !== undefined && own[name] !== "none")) return false;
    const step = parseTransform(own.transform ?? "");
    const opacity = numberOf(own.opacity, 1);
    if (!step || !Number.isFinite(opacity)) return false;
    const style = Object.fromEntries(Object.keys(INHERITED).map((name) => [name, own[name] ?? inherited[name]]));
    const placed = multiply(matrix, step);
    if (opacity >= 1) return this.drawContent(node, placed, style, target, depth);
    const layer = new Float32Array(target.length);
    if (!this.drawContent(node, placed, style, layer, depth)) return false;
    const share = Math.max(0, opacity);
    for (let at = 0; at < layer.length; at += 4)
      if (layer[at + 3] > 0) putOver(target, at, layer[at] * share, layer[at + 1] * share, layer[at + 2] * share, layer[at + 3] * share);
    return true;
  }

  private drawContent(node: XmlNode, matrix: Affine, style: Style, target: Float32Array, depth: number): boolean {
    if (node.tag === "g" || node.tag === "svg") return elementsOf(node).every((child) => this.draw(child, matrix, style, target, depth + 1));
    if (node.tag === "use") {
      const original = findById(this.root, (node.attrs.href ?? node.attrs["xlink:href"] ?? "").replace(/^#/, ""));
      const moved = multiply(matrix, [1, 0, 0, 1, numberOf(node.attrs.x), numberOf(node.attrs.y)]);
      return original !== null && this.draw(original, moved, style, target, depth + 1);
    }
    const data = shapeData(node);
    return data !== null && this.drawShape(data, matrix, style, target);
  }

  private drawShape(data: string, matrix: Affine, style: Style, target: Float32Array): boolean {
    const scale = Math.max(Math.hypot(matrix[0], matrix[1]), Math.hypot(matrix[2], matrix[3]));
    if (!Number.isFinite(scale)) return false;
    if (scale === 0) return true;
    const tolerance = TOLERANCE / scale;
    const contours = pathContours(data, tolerance);
    if (!contours) return false;
    const shapes = contours.map(({ points }) => points);
    if (!this.paint(shapes, style["fill-rule"], "fill", matrix, style, target)) return false;
    if (style.stroke === "none") return true;
    const width = numberOf(style["stroke-width"]);
    const miterLimit = numberOf(style["stroke-miterlimit"]);
    if (style["stroke-dasharray"] !== "none" || !Number.isFinite(width) || !Number.isFinite(miterLimit)) return false;
    const outline = strokeOutline(contours, { width, miterLimit, cap: style["stroke-linecap"], join: style["stroke-linejoin"] }, tolerance);
    return this.paint(outline, "nonzero", "stroke", matrix, style, target);
  }

  private paint(shapes: ReturnType<typeof strokeOutline>, rule: string, kind: "fill" | "stroke", matrix: Affine, style: Style, target: Float32Array): boolean {
    const opacity = numberOf(style[`${kind}-opacity`]);
    if (style[kind].startsWith("url(") || !Number.isFinite(opacity)) return false;
    const [red, green, blue, alpha] = this.colorOf(style[kind], style);
    const strength = (alpha / 255) * Math.min(1, Math.max(0, opacity));
    if (strength === 0) return true;
    const placed = shapes.map((shape) => shape.map((point) => transformPoint(matrix, point)));
    fillCoverage(placed, rule === "evenodd" ? "evenodd" : "nonzero", this.width, this.height).forEach((covered, index) => {
      const share = Math.min(1, covered) * strength;
      if (share > 0) putOver(target, index * 4, red * share, green * share, blue * share, share);
    });
    return true;
  }

  private colorOf(value: string, style: Style): Rgba {
    const isCurrent = (name: string): boolean => name.toLowerCase() === "currentcolor";
    const named = isCurrent(value) ? style.color : value;
    return isCurrent(named) ? this.color : parseCssColor(named);
  }
}

/** The part of an icon that is on the canvas, as large as fits into `box`, or null when it cannot be drawn. */
export function paintIcon(
  glyph: IconGlyph,
  box: { x: number; y: number; w: number; h: number },
  canvas: { width: number; height: number },
  color: Rgba,
): IconPicture | null {
  const root = parseXml(`<svg>${glyph.body}</svg>`);
  if (!root || !(glyph.width > 0 && glyph.height > 0)) return null;
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const width = Math.max(0, Math.min(canvas.width, Math.ceil(box.x + box.w)) - x);
  const height = Math.max(0, Math.min(canvas.height, Math.ceil(box.y + box.h)) - y);
  const scale = Math.min(box.w / glyph.width, box.h / glyph.height);
  const left = box.x - x + (box.w - glyph.width * scale) / 2;
  const top = box.y - y + (box.h - glyph.height * scale) / 2;
  const pixels = new Float32Array(width * height * 4);
  const isDrawn = new IconPainter(root, width, height, color).draw(root, [scale, 0, 0, scale, left, top], INHERITED, pixels);
  return isDrawn ? { x, y, width, height, pixels } : null;
}
