// Imports an SVG as editable layers: basic shapes, simple paths, text and
// groups become frames, rects, ellipses and text layers. Gradients, clip
// paths, filters and other unsupported features fall back to one image layer.

import { embedImage } from "../../core/design/image-embed.ts";
import { createNode, type DesignDoc, type DesignNode } from "../../core/design/model.ts";
import { findNode } from "../../core/design/tree.ts";
import { svgDataUrl } from "./svg-data-url.ts";
import { layersIn, UnsupportedSvg } from "./svg-shapes.ts";
import { parseLength } from "./svg-style.ts";
import { parseAttributes, parseXml } from "./xml.ts";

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

/** What an SVG source says that only a picture can show. */
const PICTURE_ONLY: ReadonlyArray<[pattern: RegExp, reason: string]> = [
  [
    /<\s*(?:linearGradient|radialGradient|clipPath|mask|filter|pattern|use|image|foreignObject|symbol|marker|textPath)\b/i,
    "uses gradients, clip paths, filters or other unsupported SVG features",
  ],
  [/\b(?:filter|clip-path|mask)\s*=|url\(\s*#|currentColor/i, "uses filters, clip paths, masks or gradients"],
  [/transform\s*=\s*["'][^"']*(?:rotate|skew|matrix\(\s*-?[\d.]+\s+[^\s,]+)/i, "uses rotated or skewed transforms"],
];

const viewBoxOf = ({ viewBox }: Record<string, string>): number[] => {
  const numbers = viewBox
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  return numbers?.length === 4 ? numbers : [];
};

/** The size an SVG gives itself, readable even when the rest of it is not. */
function sizeOf(source: string): { width: number; height: number } {
  const tag = /<svg\b(?:"[^"]*"|'[^']*'|[^>])*>/i.exec(source)?.[0];
  const attrs = tag ? parseAttributes(tag.replace(/^<svg/i, "").replace(/\/?>$/, "")) : {};
  const [, , boxWidth, boxHeight] = viewBoxOf(attrs);
  const pick = (length: string | undefined, inBox: number | undefined): number => {
    const size = parseLength(length) ?? inBox ?? 0;
    return size > 0 ? size : 160;
  };
  return { width: pick(attrs.width, boxWidth), height: pick(attrs.height, boxHeight) };
}

export function parseSvgLayers(source: string, options: SvgImportOptions = {}): ParsedSvg {
  const own = sizeOf(source);
  const asPicture = (reason: string, width = options.width ?? own.width, height = options.height ?? own.height): ParsedSvg => ({
    frame: null,
    width,
    height,
    fallback: true,
    reason,
  });
  if (!/<svg[\s>]/i.test(source)) return asPicture("not an SVG");
  const known = PICTURE_ONLY.find(([pattern]) => pattern.test(source));
  if (known) return asPicture(known[1]);
  const svg = parseXml(source);
  if (!svg) return asPicture("could not read the SVG");

  const viewBox = viewBoxOf(svg.attrs);
  const hasViewBox = viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0;
  const sourceWidth = parseLength(svg.attrs.width) ?? (hasViewBox ? viewBox[2] : 100);
  const sourceHeight = parseLength(svg.attrs.height) ?? (hasViewBox ? viewBox[3] : 100);
  const width = options.width ?? (sourceWidth > 0 ? sourceWidth : 100);
  const height = options.height ?? (sourceHeight > 0 ? sourceHeight : 100);
  const [left, top, boxWidth, boxHeight] = hasViewBox ? viewBox : [0, 0, sourceWidth || width, sourceHeight || height];
  const sx = width / (boxWidth || width || 1);
  const sy = height / (boxHeight || height || 1);

  let children: DesignNode[];
  try {
    children = layersIn(svg, { a: sx, d: sy, e: -left * sx, f: -top * sy });
  } catch (error) {
    if (error instanceof UnsupportedSvg) return asPicture("uses a transform or SVG feature that cannot be drawn as layers", width, height);
    throw error;
  }
  if (children.length === 0) return asPicture("the SVG has no supported shapes", width, height);
  const frame = createNode("frame", {
    name: options.name || svg.attrs.id || "SVG",
    x: options.x ?? 0,
    y: options.y ?? 0,
    w: Math.round(width * 100) / 100,
    h: Math.round(height * 100) / 100,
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
  const parent = options.parentId ? findNode(doc.root, options.parentId) : null;
  if (parent) parent.children.push(node);
  else doc.root.push(node);
  return { ids: [node.id], fallback: parsed.fallback, reason: parsed.reason, width: node.w, height: node.h };
}
