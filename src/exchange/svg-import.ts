// Imports an SVG as editable layers: basic shapes, simple paths, text and
// groups become frames, rects, ellipses and text layers. Gradients, clip
// paths, filters and other unsupported features fall back to one image layer.

import { createNode, type DesignDoc, type DesignNode, type NodeType } from "../core/model.ts";
import { estimateTextWidth } from "../core/text-metrics.ts";
import { embedImage } from "../core/image-embed.ts";

export interface SvgImportOptions {
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface ParsedSvg {
  frame: DesignNode | null;
  width: number;
  height: number;
  fallback: boolean;
  reason?: string;
}

interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: Array<XmlNode | string>;
}

interface Matrix {
  a: number;
  d: number;
  e: number;
  f: number;
}

interface InheritedStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
  fontSize: number;
  fontWeight: number;
  fontFamily?: string;
  textAnchor: "start" | "middle" | "end";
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

const NAMED_COLORS: Record<string, string> = {
  black: "#000000",
  white: "#FFFFFF",
  red: "#FF0000",
  green: "#008000",
  blue: "#0000FF",
  yellow: "#FFFF00",
  orange: "#FFA500",
  purple: "#800080",
  gray: "#808080",
  grey: "#808080",
  silver: "#C0C0C0",
  navy: "#000080",
  teal: "#008080",
  maroon: "#800000",
  olive: "#808000",
  lime: "#00FF00",
  aqua: "#00FFFF",
  cyan: "#00FFFF",
  fuchsia: "#FF00FF",
  magenta: "#FF00FF",
  transparent: "none",
};

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1].toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    const map: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
    return map[name.toLowerCase()] ?? whole;
  });
}

function parseAttributes(text: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([A-Za-z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  for (const match of text.matchAll(pattern)) {
    attrs[match[1]] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

/** A forgiving XML reader for SVG markup. */
function parseXml(source: string): XmlNode | null {
  const cleaned = source
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_all, text: string) => text.replace(/</g, "&lt;").replace(/>/g, "&gt;"));
  const root: XmlNode = { tag: "#root", attrs: {}, children: [] };
  const stack: XmlNode[] = [root];
  const tagPattern = /<(\/?)([A-Za-z_][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  let consumed = 0;
  for (const match of cleaned.matchAll(tagPattern)) {
    consumed = match.index + match[0].length;
    const [, closing, tag, attrText, selfClosing, text] = match;
    if (text !== undefined) {
      if (text.trim()) stack[stack.length - 1].children.push(decodeEntities(text));
      continue;
    }
    if (!tag) continue;
    if (closing) {
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tag === tag) {
          stack.length = index;
          break;
        }
      }
      continue;
    }
    const node: XmlNode = { tag, attrs: parseAttributes(attrText ?? ""), children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) stack.push(node);
  }
  if (consumed < cleaned.trimEnd().length && root.children.length === 0) return null;
  const svg = root.children.find((child): child is XmlNode => typeof child !== "string" && child.tag.toLowerCase() === "svg");
  return svg ?? null;
}

function styleMap(attrs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const declaration of (attrs.style ?? "").split(";")) {
    const colon = declaration.indexOf(":");
    if (colon < 0) continue;
    out[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim();
  }
  return out;
}

function parseNumber(value: string | undefined, fallback = 0): number {
  if (!value) return fallback;
  const match = /-?\d*\.?\d+(?:e[-+]?\d+)?/i.exec(value);
  return match ? Number(match[0]) : fallback;
}

function parseLength(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(-?\d*\.?\d+)(px|pt|mm|cm|in|%)?\s*$/i.exec(value);
  if (!match) return null;
  const number = Number(match[1]);
  if (!Number.isFinite(number)) return null;
  if (match[2] === "pt") return (number * 4) / 3;
  if (match[2] === "%") return null;
  return number;
}

function parseColor(value: string | undefined, style: InheritedStyle): string | "none" | null {
  if (value === undefined) return null;
  const token = value.trim();
  if (!token || token === "none" || token === "transparent") return "none";
  if (token === "currentColor") return style.fill === "none" ? "#000000" : style.fill;
  if (/^url\(/i.test(token)) return null;
  if (/^#[0-9a-f]{3,8}$/i.test(token)) return token;
  if (/^rgba?\(/i.test(token)) return token;
  const named = NAMED_COLORS[token.toLowerCase()];
  return named ?? "#000000";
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

function pathBounds(d: string): { x: number; y: number; w: number; h: number } | null {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
  if (!tokens) return null;
  let index = 0;
  let command = "";
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const include = (x: number, y: number): void => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  const next = (): number => Number.parseFloat(tokens[index++] ?? "0");
  while (index < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[index])) command = tokens[index++];
    if (!command) return null;
    const relative = command === command.toLowerCase();
    const upper = command.toUpperCase();
    if (upper === "Z") {
      cx = startX;
      cy = startY;
      include(cx, cy);
      command = "";
      continue;
    }
    if (upper === "M" || upper === "L" || upper === "T") {
      if (index + 1 >= tokens.length + 1) break;
      const x = next();
      const y = next();
      const px = relative ? cx + x : x;
      const py = relative ? cy + y : y;
      cx = px;
      cy = py;
      if (upper === "M") {
        startX = cx;
        startY = cy;
        command = relative ? "l" : "L";
      }
      include(cx, cy);
    } else if (upper === "H") {
      const x = next();
      cx = relative ? cx + x : x;
      include(cx, cy);
    } else if (upper === "V") {
      const y = next();
      cy = relative ? cy + y : y;
      include(cx, cy);
    } else if (upper === "C") {
      const x1 = next(),
        y1 = next(),
        x2 = next(),
        y2 = next(),
        x = next(),
        y = next();
      for (const [px, py] of [
        [x1, y1],
        [x2, y2],
        [x, y],
      ])
        include(relative ? cx + px : px, relative ? cy + py : py);
      cx = relative ? cx + x : x;
      cy = relative ? cy + y : y;
    } else if (upper === "S" || upper === "Q") {
      const x1 = next(),
        y1 = next(),
        x = next(),
        y = next();
      for (const [px, py] of [
        [x1, y1],
        [x, y],
      ])
        include(relative ? cx + px : px, relative ? cy + py : py);
      cx = relative ? cx + x : x;
      cy = relative ? cy + y : y;
    } else if (upper === "A") {
      next();
      next();
      next();
      next();
      next();
      const x = next(),
        y = next();
      const px = relative ? cx + x : x;
      const py = relative ? cy + y : y;
      include(px, py);
      cx = px;
      cy = py;
    } else {
      return null;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
  return { x: minX, y: minY, w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) };
}

function svgBase64(source: string): string {
  const bytes = new TextEncoder().encode(source);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
}

export function svgDataUrl(source: string): string {
  return `data:image/svg+xml;base64,${svgBase64(source)}`;
}

/** Reads an embedded SVG data URL back into its source. */
export function decodeSvgDataUrl(url: string): string | null {
  const match = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!match) return null;
  try {
    const binary = globalThis.atob(match[1]);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function parseSvgLayers(source: string, options: SvgImportOptions = {}): ParsedSvg {
  const svgTag = /<svg\b(?:"[^"]*"|'[^']*'|[^>])*>/i.exec(source)?.[0];
  const rootAttrs = svgTag ? parseAttributes(svgTag.replace(/^<svg/i, "").replace(/\/?>$/, "")) : {};
  const rootViewBox =
    rootAttrs.viewBox
      ?.trim()
      .split(/[\s,]+/)
      .map(Number) ?? [];
  const rootWidth = parseLength(rootAttrs.width) ?? (rootViewBox.length === 4 && rootViewBox[2] > 0 ? rootViewBox[2] : null);
  const rootHeight = parseLength(rootAttrs.height) ?? (rootViewBox.length === 4 && rootViewBox[3] > 0 ? rootViewBox[3] : null);
  const fallbackWidth = options.width ?? (rootWidth && rootWidth > 0 ? rootWidth : 160);
  const fallbackHeight = options.height ?? (rootHeight && rootHeight > 0 ? rootHeight : 160);
  const fallback = (reason: string, width = fallbackWidth, height = fallbackHeight): ParsedSvg => ({ frame: null, width, height, fallback: true, reason });
  if (!/<svg[\s>]/i.test(source)) return fallback("not an SVG");
  if (/<\s*(?:linearGradient|radialGradient|clipPath|mask|filter|pattern|use|image|foreignObject|symbol|marker|textPath)\b/i.test(source)) {
    return fallback("uses gradients, clip paths, filters or other unsupported SVG features");
  }
  if (/\b(?:filter|clip-path|mask)\s*=|url\(\s*#|currentColor/i.test(source)) return fallback("uses filters, clip paths, masks or gradients");
  if (/transform\s*=\s*["'][^"']*(?:rotate|skew|matrix\(\s*-?[\d.]+\s+[^\s,]+)/i.test(source)) return fallback("uses rotated or skewed transforms");
  const svg = parseXml(source);
  if (!svg) return fallback("could not read the SVG");

  const viewBox =
    svg.attrs.viewBox
      ?.trim()
      .split(/[\s,]+/)
      .map(Number) ?? [];
  const hasViewBox = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0;
  const sourceWidth = parseLength(svg.attrs.width) ?? (hasViewBox ? viewBox[2] : 100);
  const sourceHeight = parseLength(svg.attrs.height) ?? (hasViewBox ? viewBox[3] : 100);
  const width = options.width ?? (sourceWidth > 0 ? sourceWidth : 100);
  const height = options.height ?? (sourceHeight > 0 ? sourceHeight : 100);
  const vbX = hasViewBox ? viewBox[0] : 0;
  const vbY = hasViewBox ? viewBox[1] : 0;
  const vbW = hasViewBox ? viewBox[2] : sourceWidth || width;
  const vbH = hasViewBox ? viewBox[3] : sourceHeight || height;
  const sx = width / (vbW || width || 1);
  const sy = height / (vbH || height || 1);
  const rootMatrix: Matrix = { a: sx, d: sy, e: -vbX * sx, f: -vbY * sy };
  let failed = false;

  const baseStyle: InheritedStyle = {
    fill: "#000000",
    stroke: "none",
    strokeWidth: 1,
    opacity: 1,
    fillOpacity: 1,
    strokeOpacity: 1,
    fontSize: 16,
    fontWeight: 400,
    textAnchor: "start",
  };

  const styleFor = (node: XmlNode, parent: InheritedStyle): InheritedStyle => {
    const inline = styleMap(node.attrs);
    const read = (name: string): string | undefined => inline[name] ?? node.attrs[name];
    const fill = read("fill");
    const stroke = read("stroke");
    const fontSize = parseLength(read("font-size"));
    const fontWeight = Number(read("font-weight"));
    const anchor = read("text-anchor");
    return {
      fill: fill !== undefined ? (parseColor(fill, parent) ?? "none") : parent.fill,
      stroke: stroke !== undefined ? (parseColor(stroke, parent) ?? "none") : parent.stroke,
      strokeWidth: read("stroke-width") !== undefined ? Math.max(0, parseNumber(read("stroke-width"), 1)) : parent.strokeWidth,
      opacity: parent.opacity * (read("opacity") !== undefined ? Math.max(0, Math.min(1, parseNumber(read("opacity"), 1))) : 1),
      fillOpacity: parent.fillOpacity * (read("fill-opacity") !== undefined ? Math.max(0, Math.min(1, parseNumber(read("fill-opacity"), 1))) : 1),
      strokeOpacity: parent.strokeOpacity * (read("stroke-opacity") !== undefined ? Math.max(0, Math.min(1, parseNumber(read("stroke-opacity"), 1))) : 1),
      fontSize: fontSize ?? parent.fontSize,
      fontWeight: Number.isFinite(fontWeight) && fontWeight > 0 ? fontWeight : parent.fontWeight,
      fontFamily: read("font-family") ?? parent.fontFamily,
      textAnchor: anchor === "middle" || anchor === "end" ? anchor : anchor === "start" ? "start" : parent.textAnchor,
    };
  };

  const shared = (node: XmlNode, style: InheritedStyle, type: NodeType, name: string, fill: string, stroke: string, scale = 1): Partial<DesignNode> => {
    const opacity = round(Math.max(0, Math.min(1, style.opacity)));
    const color = fill !== "none" ? fill : "none";
    return {
      name,
      type,
      fill: color,
      radius: 0,
      opacity,
      border: stroke !== "none" && style.strokeWidth > 0 ? { color: stroke, width: round(style.strokeWidth * scale) } : null,
      text: "",
      ...(fill !== "none" && style.fillOpacity < 1 && /^#[0-9a-f]{6}$/i.test(fill)
        ? {
            fill: `${fill}${Math.round(style.fillOpacity * 255)
              .toString(16)
              .padStart(2, "0")
              .toUpperCase()}`,
          }
        : {}),
    };
  };

  const convert = (node: XmlNode, matrix: Matrix, parentStyle: InheritedStyle, depth: number): DesignNode[] => {
    if (failed || depth > 40) return [];
    const tag = node.tag;
    if (UNSUPPORTED_TAGS.has(tag)) {
      failed = true;
      return [];
    }
    if (SKIPPED_TAGS.has(tag)) return [];
    const nextMatrix = parseTransform(node.attrs.transform, matrix);
    if (!nextMatrix) {
      failed = true;
      return [];
    }
    const style = styleFor(node, parentStyle);
    const name = node.attrs.id || tag[0].toUpperCase() + tag.slice(1);
    // Circle and ellipse have their own dedicated element names; keep the map small.
    switch (tag) {
      case "svg": {
        const children = node.children.flatMap((child) => (typeof child === "string" ? [] : convert(child, nextMatrix, style, depth + 1)));
        return children;
      }
      case "g": {
        const children = node.children.flatMap((child) => (typeof child === "string" ? [] : convert(child, nextMatrix, style, depth + 1)));
        if (children.length === 0) return [];
        const minX = Math.min(...children.map((child) => child.x));
        const minY = Math.min(...children.map((child) => child.y));
        const maxX = Math.max(...children.map((child) => child.x + child.w));
        const maxY = Math.max(...children.map((child) => child.y + child.h));
        const frame = createNode("frame", {
          name: node.attrs.id || "Group",
          x: round(minX),
          y: round(minY),
          w: round(Math.max(1, maxX - minX)),
          h: round(Math.max(1, maxY - minY)),
          fill: "none",
          radius: 0,
          opacity: 1,
          children: children.map((child) => ({ ...child, x: round(child.x - minX), y: round(child.y - minY) })),
        });
        return [frame];
      }
      case "rect":
      case "RECT": {
        const x = parseNumber(node.attrs.x);
        const y = parseNumber(node.attrs.y);
        const rawWidth = parseNumber(node.attrs.width);
        const rawHeight = parseNumber(node.attrs.height);
        if (!(rawWidth > 0) || !(rawHeight > 0)) return [];
        const topLeft = point(nextMatrix, x, y);
        const rx = parseNumber(node.attrs.rx ?? node.attrs.ry);
        const nodeRect = createNode("rect", {
          ...shared(node, style, "rect", name, style.fill, style.stroke, Math.max(Math.abs(nextMatrix.a), Math.abs(nextMatrix.d))),
          x: round(topLeft.x),
          y: round(topLeft.y),
          w: round(Math.max(1, rawWidth * Math.abs(nextMatrix.a))),
          h: round(Math.max(1, rawHeight * Math.abs(nextMatrix.d))),
          radius: round(rx * Math.max(Math.abs(nextMatrix.a), Math.abs(nextMatrix.d))),
        });
        return [nodeRect];
      }
      case "circle":
      case "ellipse": {
        const cx = parseNumber(node.attrs.cx);
        const cy = parseNumber(node.attrs.cy);
        const rx = tag === "circle" ? parseNumber(node.attrs.r) : parseNumber(node.attrs.rx);
        const ry = tag === "circle" ? parseNumber(node.attrs.r) : parseNumber(node.attrs.ry);
        if (!(rx > 0) || !(ry > 0)) return [];
        const topLeft = point(nextMatrix, cx - rx, cy - ry);
        const shape = createNode("ellipse", {
          ...shared(node, style, "ellipse", name, style.fill, style.stroke, Math.max(Math.abs(nextMatrix.a), Math.abs(nextMatrix.d))),
          x: round(topLeft.x),
          y: round(topLeft.y),
          w: round(Math.max(1, 2 * rx * Math.abs(nextMatrix.a))),
          h: round(Math.max(1, 2 * ry * Math.abs(nextMatrix.d))),
          radius: 0,
        });
        return [shape];
      }
      case "line": {
        const from = point(nextMatrix, parseNumber(node.attrs.x1), parseNumber(node.attrs.y1));
        const to = point(nextMatrix, parseNumber(node.attrs.x2), parseNumber(node.attrs.y2));
        const stroke = style.stroke === "none" ? "#000000" : style.stroke;
        const thickness = Math.max(1, style.strokeWidth * Math.max(Math.abs(nextMatrix.a), Math.abs(nextMatrix.d)));
        const horizontal = Math.abs(from.y - to.y) < 0.01;
        const vertical = Math.abs(from.x - to.x) < 0.01;
        const x = round(Math.min(from.x, to.x) - (horizontal ? 0 : thickness / 2));
        const y = round(Math.min(from.y, to.y) - (vertical ? 0 : thickness / 2));
        const w = round(horizontal ? Math.abs(to.x - from.x) : thickness);
        const h = round(vertical ? Math.abs(to.y - from.y) : thickness);
        if (horizontal || vertical) {
          return [
            createNode("rect", { name, x, y, w: Math.max(1, w), h: Math.max(1, h), fill: stroke, radius: 0, border: null, opacity: round(style.opacity) }),
          ];
        }
        return [
          createNode("rect", {
            name,
            x: round(Math.min(from.x, to.x)),
            y: round(Math.min(from.y, to.y)),
            w: round(Math.max(thickness, Math.abs(to.x - from.x))),
            h: round(Math.max(thickness, Math.abs(to.y - from.y))),
            fill: "none",
            radius: 0,
            border: { color: stroke, width: round(thickness) },
            opacity: round(style.opacity),
          }),
        ];
      }
      case "polyline":
      case "polygon": {
        const numbers = (node.attrs.points ?? "")
          .trim()
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(Number);
        if (numbers.length < 4) return [];
        const points: Array<{ x: number; y: number }> = [];
        for (let index = 0; index + 1 < numbers.length; index += 2) points.push(point(nextMatrix, numbers[index], numbers[index + 1]));
        const minX = Math.min(...points.map((entry) => entry.x));
        const minY = Math.min(...points.map((entry) => entry.y));
        const maxX = Math.max(...points.map((entry) => entry.x));
        const maxY = Math.max(...points.map((entry) => entry.y));
        const fill = tag === "polygon" ? style.fill : "none";
        const scale = Math.max(Math.abs(nextMatrix.a), Math.abs(nextMatrix.d));
        return [
          createNode("rect", {
            name,
            x: round(minX),
            y: round(minY),
            w: round(Math.max(1, maxX - minX)),
            h: round(Math.max(1, maxY - minY)),
            fill,
            radius: 0,
            border: style.stroke !== "none" && style.strokeWidth > 0 ? { color: style.stroke, width: round(Math.max(0.5, style.strokeWidth * scale)) } : null,
            opacity: round(style.opacity * (fill !== "none" ? style.fillOpacity : style.strokeOpacity)),
          }),
        ];
      }
      case "path": {
        const bounds = pathBounds(node.attrs.d ?? "");
        if (!bounds) return [];
        const topLeft = point(nextMatrix, bounds.x, bounds.y);
        return [
          createNode("rect", {
            ...shared(node, style, "rect", name, style.fill, style.stroke, Math.max(Math.abs(nextMatrix.a), Math.abs(nextMatrix.d))),
            x: round(topLeft.x),
            y: round(topLeft.y),
            w: round(Math.max(1, bounds.w * Math.abs(nextMatrix.a))),
            h: round(Math.max(1, bounds.h * Math.abs(nextMatrix.d))),
            radius: 0,
          }),
        ];
      }
      case "text": {
        const value = textContent(node);
        if (!value) return [];
        const x = parseNumber(node.attrs.x);
        const y = parseNumber(node.attrs.y);
        const fontSize = style.fontSize * Math.max(Math.abs(nextMatrix.a), Math.abs(nextMatrix.d));
        const widthEstimate = estimateTextWidth(value, fontSize, style.fontWeight);
        const anchorPoint = point(nextMatrix, x, y);
        let left = anchorPoint.x;
        if (style.textAnchor === "middle") left -= widthEstimate / 2;
        else if (style.textAnchor === "end") left -= widthEstimate;
        const top = anchorPoint.y - fontSize * 0.8;
        const color = style.fill === "none" ? style.stroke : style.fill;
        const align = style.textAnchor === "middle" ? "center" : style.textAnchor === "end" ? "right" : "left";
        return [
          createNode("text", {
            name: node.attrs.id || value.slice(0, 40),
            text: value,
            x: round(left),
            y: round(top),
            w: round(Math.max(1, widthEstimate)),
            h: round(Math.max(1, fontSize * 1.3)),
            fill: "none",
            radius: 0,
            opacity: round(style.opacity),
            fontSize: round(fontSize),
            fontWeight: style.fontWeight,
            textColor: color,
            align,
            ...(style.fontFamily ? { fontFamily: style.fontFamily } : {}),
          }),
        ];
      }
      default: {
        if (node.children.length === 0) return [];
        return node.children.flatMap((child) => (typeof child === "string" ? [] : convert(child, nextMatrix, style, depth + 1)));
      }
    }
  };

  const children = svg.children.flatMap((child) => (typeof child === "string" ? [] : convert(child, rootMatrix, baseStyle, 1)));
  if (failed) return fallback("uses a transform or SVG feature that cannot be drawn as layers", width, height);
  if (children.length === 0) return fallback("the SVG has no supported shapes", width, height);
  const frame = createNode("frame", {
    name: options.name || svg.attrs.id || "SVG",
    x: options.x ?? 0,
    y: options.y ?? 0,
    w: round(width),
    h: round(height),
    fill: "none",
    radius: 0,
    children,
  });
  return { frame, width, height, fallback: false };
}

export interface SvgImportResult {
  ids: string[];
  fallback: boolean;
  reason?: string;
  width: number;
  height: number;
}

/** Adds an SVG to a document as editable layers, or as one image layer when unsupported. */
export function importSvgIntoDoc(doc: DesignDoc, source: string, options: SvgImportOptions & { parentId?: string | null } = {}): SvgImportResult {
  const parsed = parseSvgLayers(source, options);
  let node: DesignNode;
  if (parsed.fallback || !parsed.frame) {
    const name = options.name || "SVG";
    const image = embedImage(doc, `${name}.svg`, svgDataUrl(source));
    node = createNode("image", {
      name,
      x: options.x ?? 0,
      y: options.y ?? 0,
      w: options.width ?? parsed.width,
      h: options.height ?? parsed.height,
      fill: "none",
      radius: 0,
      image,
      imageFit: "contain",
    });
  } else node = parsed.frame;
  const parent = options.parentId ? findParentNode(doc, options.parentId) : null;
  if (parent) parent.children.push(node);
  else doc.root.push(node);
  return { ids: [node.id], fallback: parsed.fallback, reason: parsed.reason, width: node.w, height: node.h };
}

function findParentNode(doc: DesignDoc, id: string): DesignNode | null {
  let found: DesignNode | null = null;
  const visit = (nodes: DesignNode[]): void => {
    for (const node of nodes) {
      if (node.id === id) found = node;
      else visit(node.children);
    }
  };
  visit(doc.root);
  return found;
}
