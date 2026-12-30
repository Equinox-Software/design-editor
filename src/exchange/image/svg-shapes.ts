// Turns the elements of an SVG into layers.

import { createNode, type DesignNode } from "../../core/design/model.ts";
import { DEFAULT_LINE_HEIGHT, estimateTextWidth } from "../../core/design/text-metrics.ts";
import { type Bounds, boundsOf } from "../../core/geometry/box.ts";
import { pathBounds } from "./svg-path-bounds.ts";
import { BASE_STYLE, type InheritedStyle, parseNumber, styleOf } from "./svg-style.ts";
import type { XmlNode } from "./xml.ts";

/** Scales and moves; layers cannot be turned or skewed. */
export interface Matrix {
  a: number;
  d: number;
  e: number;
  f: number;
}

const UNSUPPORTED_TAGS = new Set([
  "linearGradient",
  "radialGradient",
  "clipPath",
  "mask",
  "filter",
  "pattern",
  "use",
  "image",
  "foreignObject",
  "symbol",
  "marker",
  "textPath",
]);
const SKIPPED_TAGS = new Set(["defs", "title", "desc", "style", "metadata", "script", "noscript"]);

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseTransform(attr: string | undefined, parent: Matrix): Matrix | null {
  if (!attr) return parent;
  let current = { ...parent };
  const pattern = /(translate|scale|matrix)\s*\(([^)]*)\)/g;
  const cleaned = attr.trim();
  let matched = "";
  for (const match of cleaned.matchAll(pattern)) {
    matched += match[0];
    const numbers = match[2]
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (numbers.some((value) => !Number.isFinite(value))) return null;
    if (match[1] === "translate") {
      const tx = numbers[0] ?? 0;
      const ty = numbers[1] ?? 0;
      current = { ...current, e: current.e + current.a * tx, f: current.f + current.d * ty };
    } else if (match[1] === "scale") {
      const sx = numbers[0] ?? 1;
      const sy = numbers[1] ?? sx;
      current = { ...current, a: current.a * sx, d: current.d * sy };
    } else if (match[1] === "matrix") {
      if (numbers.length < 6) return null;
      const [a, b, c, d, e, f] = numbers;
      if (Math.abs(b) > 1e-6 || Math.abs(c) > 1e-6) return null;
      current = { a: current.a * a, d: current.d * d, e: current.e + current.a * e, f: current.f + current.d * f };
    }
  }
  if (cleaned.replace(/\s+/g, "") !== matched.replace(/\s+/g, "")) return null;
  return current;
}

function point(matrix: Matrix, x: number, y: number): { x: number; y: number } {
  return { x: matrix.a * x + matrix.e, y: matrix.d * y + matrix.f };
}

function textContent(node: XmlNode): string {
  return node.children
    .map((child) => (typeof child === "string" ? child : child.tag === "tspan" ? textContent(child) : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** An element with what applies to it from the ones around it. */
interface Element {
  node: XmlNode;
  matrix: Matrix;
  style: InheritedStyle;
  name: string;
  /** How much larger lines and text get. */
  scale: number;
  layersInside: () => DesignNode[];
}

type Convert = (element: Element) => DesignNode[];

const MAX_DEPTH = 40;

/** Thrown for what only a picture can show. */
export class UnsupportedSvg extends Error {}

/** The place of a box in the design; a layer is at least a pixel wide and high. */
function placed(matrix: Matrix, { x, y, w, h }: Bounds): Bounds {
  const corner = point(matrix, x, y);
  return { x: round(corner.x), y: round(corner.y), w: round(Math.max(1, w * Math.abs(matrix.a))), h: round(Math.max(1, h * Math.abs(matrix.d))) };
}

function withOpacity(color: string, opacity: number): string {
  if (opacity >= 1 || !/^#[0-9a-f]{6}$/i.test(color)) return color;
  const alpha = Math.round(opacity * 255).toString(16);
  return `${color}${alpha.padStart(2, "0").toUpperCase()}`;
}

const lookOf = ({ name, style, scale }: Element): Partial<DesignNode> => ({
  name,
  fill: withOpacity(style.fill, style.fillOpacity),
  radius: 0,
  opacity: round(Math.max(0, Math.min(1, style.opacity))),
  border: style.stroke !== "none" && style.strokeWidth > 0 ? { color: style.stroke, width: round(style.strokeWidth * scale) } : null,
});

const convertGroup: Convert = ({ node, layersInside }) => {
  const children = layersInside();
  const bounds = boundsOf(children);
  if (!bounds) return [];
  return [
    createNode("frame", {
      name: node.attrs.id || "Group",
      x: round(bounds.x),
      y: round(bounds.y),
      w: round(Math.max(1, bounds.w)),
      h: round(Math.max(1, bounds.h)),
      fill: "none",
      radius: 0,
      opacity: 1,
      children: children.map((child) => ({ ...child, x: round(child.x - bounds.x), y: round(child.y - bounds.y) })),
    }),
  ];
};

const convertRect: Convert = (element) => {
  const { attrs } = element.node;
  const box = { x: parseNumber(attrs.x), y: parseNumber(attrs.y), w: parseNumber(attrs.width), h: parseNumber(attrs.height) };
  if (!(box.w > 0) || !(box.h > 0)) return [];
  const radius = round(parseNumber(attrs.rx ?? attrs.ry) * element.scale);
  return [createNode("rect", { ...lookOf(element), ...placed(element.matrix, box), radius })];
};

const convertEllipse: Convert = (element) => {
  const { attrs, tag } = element.node;
  const rx = parseNumber(tag === "circle" ? attrs.r : attrs.rx);
  const ry = parseNumber(tag === "circle" ? attrs.r : attrs.ry);
  if (!(rx > 0) || !(ry > 0)) return [];
  const box = { x: parseNumber(attrs.cx) - rx, y: parseNumber(attrs.cy) - ry, w: 2 * rx, h: 2 * ry };
  return [createNode("ellipse", { ...lookOf(element), ...placed(element.matrix, box) })];
};

/** A line along an axis is a thin box; any other one shows as the frame it runs across. */
const convertLine: Convert = ({ node: { attrs }, matrix, style, name, scale }) => {
  const from = point(matrix, parseNumber(attrs.x1), parseNumber(attrs.y1));
  const to = point(matrix, parseNumber(attrs.x2), parseNumber(attrs.y2));
  const color = style.stroke === "none" ? "#000000" : style.stroke;
  const thickness = Math.max(1, style.strokeWidth * scale);
  const [x, y] = [Math.min(from.x, to.x), Math.min(from.y, to.y)];
  const [w, h] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)];
  const isHorizontal = h < 0.01;
  const isVertical = w < 0.01;
  const look = { name, radius: 0, opacity: round(style.opacity) };
  if (!isHorizontal && !isVertical) {
    const box = { x: round(x), y: round(y), w: round(Math.max(thickness, w)), h: round(Math.max(thickness, h)) };
    return [createNode("rect", { ...look, ...box, fill: "none", border: { color, width: round(thickness) } })];
  }
  return [
    createNode("rect", {
      ...look,
      x: round(x - (isHorizontal ? 0 : thickness / 2)),
      y: round(y - (isVertical ? 0 : thickness / 2)),
      w: Math.max(1, round(isHorizontal ? w : thickness)),
      h: Math.max(1, round(isVertical ? h : thickness)),
      fill: color,
      border: null,
    }),
  ];
};

const convertPolygon: Convert = ({ node, matrix, style, name, scale }) => {
  const numbers = (node.attrs.points ?? "")
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (numbers.length < 4) return [];
  const corners: Bounds[] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) corners.push({ ...point(matrix, numbers[index], numbers[index + 1]), w: 0, h: 0 });
  const bounds = boundsOf(corners)!;
  const fill = node.tag === "polygon" ? style.fill : "none";
  return [
    createNode("rect", {
      name,
      x: round(bounds.x),
      y: round(bounds.y),
      w: round(Math.max(1, bounds.w)),
      h: round(Math.max(1, bounds.h)),
      fill,
      radius: 0,
      border: style.stroke !== "none" && style.strokeWidth > 0 ? { color: style.stroke, width: round(Math.max(0.5, style.strokeWidth * scale)) } : null,
      opacity: round(style.opacity * (fill === "none" ? style.strokeOpacity : style.fillOpacity)),
    }),
  ];
};

const convertPath: Convert = (element) => {
  const bounds = pathBounds(element.node.attrs.d ?? "");
  return bounds ? [createNode("rect", { ...lookOf(element), ...placed(element.matrix, bounds) })] : [];
};

const TEXT_ANCHORS = { start: { align: "left", share: 0 }, middle: { align: "center", share: 1 / 2 }, end: { align: "right", share: 1 } } as const;

const convertText: Convert = ({ node, matrix, style, scale }) => {
  const text = textContent(node);
  if (!text) return [];
  const fontSize = style.fontSize * scale;
  const width = estimateTextWidth(text, fontSize, style.fontWeight);
  const at = point(matrix, parseNumber(node.attrs.x), parseNumber(node.attrs.y));
  const { align, share } = TEXT_ANCHORS[style.textAnchor];
  return [
    createNode("text", {
      name: node.attrs.id || text.slice(0, 40),
      text,
      x: round(at.x - width * share),
      y: round(at.y - fontSize * 0.8),
      w: round(Math.max(1, width)),
      h: round(Math.max(1, fontSize * DEFAULT_LINE_HEIGHT)),
      fill: "none",
      radius: 0,
      opacity: round(style.opacity),
      fontSize: round(fontSize),
      fontWeight: style.fontWeight,
      textColor: style.fill === "none" ? style.stroke : style.fill,
      align,
      ...(style.fontFamily ? { fontFamily: style.fontFamily } : {}),
    }),
  ];
};

const convertUnknown: Convert = ({ layersInside }) => layersInside();

const CONVERTERS: ReadonlyMap<string, Convert> = new Map([
  ["g", convertGroup],
  ["rect", convertRect],
  ["RECT", convertRect],
  ["circle", convertEllipse],
  ["ellipse", convertEllipse],
  ["line", convertLine],
  ["polyline", convertPolygon],
  ["polygon", convertPolygon],
  ["path", convertPath],
  ["text", convertText],
]);

/** The layers for what is inside of an element. Throws `UnsupportedSvg` when one cannot show it. */
export function layersIn(node: XmlNode, matrix: Matrix, style: InheritedStyle = BASE_STYLE, depth = 1): DesignNode[] {
  if (depth > MAX_DEPTH) return [];
  return node.children.flatMap((child) => (typeof child === "string" ? [] : layersOf(child, matrix, style, depth)));
}

function layersOf(node: XmlNode, around: Matrix, parentStyle: InheritedStyle, depth: number): DesignNode[] {
  const { tag, attrs } = node;
  if (UNSUPPORTED_TAGS.has(tag)) throw new UnsupportedSvg();
  if (SKIPPED_TAGS.has(tag)) return [];
  const matrix = parseTransform(attrs.transform, around);
  if (!matrix) throw new UnsupportedSvg();
  const style = styleOf(node, parentStyle);
  return (CONVERTERS.get(tag) ?? convertUnknown)({
    node,
    matrix,
    style,
    name: attrs.id || tag[0].toUpperCase() + tag.slice(1),
    scale: Math.max(Math.abs(matrix.a), Math.abs(matrix.d)),
    layersInside: () => layersIn(node, matrix, style, depth + 1),
  });
}
