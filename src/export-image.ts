// Image export of mocks: a screen frame, or several states of one, as a
// standalone SVG. Pure data in, string out - the browser rasterizes it to a
// PNG for download, the MCP server hands it to an agent as text.

import type { DesignDoc, DesignNode } from "./model.ts";
import { imageOf, resolveColor, textOfNode } from "./model.ts";
import { clipsContent, computeLayout, type LayoutEntry } from "./layout.ts";
import { icons } from "./icons.ts";
import { readFlow } from "./flow.ts";
import { estimateTextWidth, wrapText } from "./text-metrics.ts";

export interface MockFrameRef {
  /** Root frame to draw - a screen or one state of it. */
  frameId: string;
  /** Caption above the frame. Sheets with several frames should title each. */
  title?: string;
}

export interface MockImageOptions {
  /** Space between frames (default 32). */
  gap?: number;
  /** Outer padding (default 24). */
  padding?: number;
  /** Canvas background (default a light neutral). */
  background?: string;
  /** Caption color (default near-black). */
  titleColor?: string;
  /** Caption size in px (default 13). */
  titleFontSize?: number;
  /** Space between a caption and its frame (default 8). */
  titleGap?: number;
}

export interface MockImage {
  svg: string;
  width: number;
  height: number;
  /** Frames that were found and drawn. */
  frameCount: number;
}

// The editor renders with the page font stack; the exported image has no page
// CSS, so it carries the same stack itself.
const FONT = `"Inter", "SF Pro Text", system-ui, -apple-system, "Segoe UI", sans-serif`;
/** The canvas text layers use line-height 1.3. */
const LINE_HEIGHT = 1.3;

function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]!);
}

export { estimateTextWidth, wrapText, type TextWidth } from "./text-metrics.ts";

// ------------------------------------------------------------ node renderer

interface RenderContext {
  doc: DesignDoc;
  layout: Map<string, LayoutEntry>;
  defs: string[];
  clipCount: number;
}

function renderText(node: DesignNode, entry: LayoutEntry, ox: number, oy: number, ctx: RenderContext): string {
  const x = entry.x - ox;
  const y = entry.y - oy;
  const fullText = textOfNode(node);
  const letterSpacing = node.letterSpacing ?? 0;
  const measure = (text: string, size: number, weight: number): number => estimateTextWidth(text, size, weight, letterSpacing);
  const lines = wrapText(fullText, entry.w, node.fontSize, node.fontWeight, measure);
  const anchor = node.align === "center" ? "middle" : node.align === "right" ? "end" : "start";
  const tx = node.align === "center" ? x + entry.w / 2 : node.align === "right" ? x + entry.w : x;
  const lineHeight = node.fontSize * (node.lineHeight ?? LINE_HEIGHT);
  const baseFill = escapeXml(resolveColor(ctx.doc, node.textColor));
  const family = node.fontFamily ? ` font-family="${escapeXml(node.fontFamily)}"` : "";
  const spacing = letterSpacing ? ` letter-spacing="${fmt(letterSpacing)}"` : "";
  const runs = node.runs && node.runs.length > 0 ? node.runs : null;
  if (!runs) {
    const tspans = lines
      .map((line, index) => {
        const ty = y + node.fontSize * 0.8 + index * lineHeight;
        return `<tspan x="${fmt(tx)}" y="${fmt(ty)}">${escapeXml(line) || "&#160;"}</tspan>`;
      })
      .join("");
    return `<text font-size="${fmt(node.fontSize)}" font-weight="${node.fontWeight}" fill="${baseFill}"${family}${spacing} text-anchor="${anchor}" xml:space="preserve">${tspans}</text>`;
  }
  // Rich runs: map each character of the wrapped lines back to its run style.
  const styles: Array<{ bold?: boolean; color?: string; link?: string; fontFamily?: string }> = [];
  for (const run of runs) for (let index = 0; index < run.text.length; index += 1) styles.push(run);
  let cursor = 0;
  const tspans: string[] = [];
  lines.forEach((line, lineIndex) => {
    const ty = y + node.fontSize * 0.8 + lineIndex * lineHeight;
    type Segment = { text: string; style: (typeof styles)[number] | undefined };
    const segments: Segment[] = [];
    for (const char of line) {
      while (cursor < fullText.length && fullText[cursor] !== char && (fullText[cursor] === " " || fullText[cursor] === "\n")) cursor += 1;
      const style = styles[Math.min(cursor, styles.length - 1)];
      cursor += 1;
      const last = segments.at(-1);
      if (last && last.style === style) last.text += char;
      else segments.push({ text: char, style });
    }
    if (segments.length === 0) {
      tspans.push(`<tspan x="${fmt(tx)}" y="${fmt(ty)}">&#160;</tspan>`);
      return;
    }
    for (const segment of segments) {
      const style = segment.style;
      const color = escapeXml(resolveColor(ctx.doc, style?.color ?? node.textColor));
      const weight = style?.bold ? Math.max(600, Math.min(900, node.fontWeight + 200)) : node.fontWeight;
      const segmentFamily = style?.fontFamily ? ` font-family="${escapeXml(style.fontFamily)}"` : "";
      const attrs = `x="${fmt(tx)}" y="${fmt(ty)}" font-weight="${weight}" fill="${color}"${segmentFamily}`;
      const content = `<tspan ${attrs}${style?.link ? ' text-decoration="underline"' : ""}>${escapeXml(segment.text)}</tspan>`;
      const safeLink = style?.link && /^(https?:|mailto:|#|\/|\.{0,2}\/)/i.test(style.link);
      tspans.push(safeLink ? `<a href="${escapeXml(style!.link!)}">${content}</a>` : content);
    }
  });
  return `<text font-size="${fmt(node.fontSize)}" font-weight="${node.fontWeight}" fill="${baseFill}"${family}${spacing} text-anchor="${anchor}" xml:space="preserve">${tspans.join("")}</text>`;
}

function renderIcon(node: DesignNode, entry: LayoutEntry, ox: number, oy: number, ctx: RenderContext): string {
  const glyph = node.icon ? icons.glyph(node.icon) : null;
  if (!glyph) return "";
  const x = entry.x - ox;
  const y = entry.y - oy;
  const color = escapeXml(resolveColor(ctx.doc, node.textColor));
  return `<svg x="${fmt(x)}" y="${fmt(y)}" width="${fmt(entry.w)}" height="${fmt(entry.h)}" viewBox="0 0 ${glyph.width} ${glyph.height}" preserveAspectRatio="xMidYMid meet" fill="currentColor" color="${color}">${glyph.body}</svg>`;
}

function shadowAttribute(node: DesignNode, ctx: RenderContext): string {
  if (!node.shadow) return "";
  const { x, y, blur, spread: _spread, color } = node.shadow;
  const resolved = resolveColor(ctx.doc, color);
  let rgb = resolved;
  let alpha = 1;
  const hex = resolved.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (hex) {
    rgb = `#${hex[1]}`;
    alpha = hex[2] ? Number.parseInt(hex[2], 16) / 255 : 1;
  } else {
    const rgba = resolved.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
    if (rgba) {
      rgb = `rgb(${rgba[1]}, ${rgba[2]}, ${rgba[3]})`;
      alpha = rgba[4] === undefined ? 1 : Number(rgba[4]);
    } else {
      rgb = "#000000";
    }
  }
  const id = `shadow-${ctx.defs.length}`;
  ctx.defs.push(
    `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feDropShadow dx="${fmt(x)}" dy="${fmt(y)}" stdDeviation="${fmt(Math.max(0, blur / 2))}" flood-color="${escapeXml(rgb)}" flood-opacity="${fmt(Math.max(0, Math.min(1, alpha)))}"/></filter>`,
  );
  return ` filter="url(#${id})"`;
}

function imageMarkup(node: DesignNode, image: string, x: number, y: number, w: number, h: number, ctx: RenderContext): string {
  if (node.imageCrop) {
    const { x: cx, y: cy, w: cw, h: ch } = node.imageCrop;
    const clip = `clip-${ctx.clipCount++}`;
    ctx.defs.push(`<clipPath id="${clip}"><rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"/></clipPath>`);
    const fullW = w / Math.max(0.001, cw);
    const fullH = h / Math.max(0.001, ch);
    const ix = x - cx * fullW;
    const iy = y - cy * fullH;
    return `<g clip-path="url(#${clip})"><image x="${fmt(ix)}" y="${fmt(iy)}" width="${fmt(fullW)}" height="${fmt(fullH)}" preserveAspectRatio="none" href="${image}"/></g>`;
  }
  const fit = node.imageFit ?? "contain";
  const focus = node.imageFocus ?? { x: 0.5, y: 0.5 };
  const ax = focus.x < 0.34 ? "xMin" : focus.x > 0.66 ? "xMax" : "xMid";
  const ay = focus.y < 0.34 ? "YMin" : focus.y > 0.66 ? "YMax" : "YMid";
  const aspect = fit === "fill" ? "none" : fit === "cover" ? `${ax}${ay} slice` : `${ax}${ay} meet`;
  return `<image x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" preserveAspectRatio="${aspect}" href="${image}"/>`;
}

function renderNode(node: DesignNode, ctx: RenderContext, ox: number, oy: number): string {
  if (!node.visible) return "";
  const entry = ctx.layout.get(node.id);
  if (!entry) return "";

  const x = entry.x - ox;
  const y = entry.y - oy;
  const w = entry.w;
  const h = entry.h;
  const rx = Math.min(node.radius, w / 2, h / 2);
  const fill = resolveColor(ctx.doc, node.fill);
  const stroke = node.border
    ? ` stroke="${escapeXml(resolveColor(ctx.doc, node.border.color))}" stroke-width="${fmt(node.border.width)}"`
    : "";
  const parts: string[] = [];
  const shadow = shadowAttribute(node, ctx);

  switch (node.type) {
    case "frame": {
      parts.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(rx)}" fill="${escapeXml(fill)}"${stroke}${shadow}/>`);
      const children = node.children.map((child) => renderNode(child, ctx, entry.x, entry.y)).join("");
      if (children) {
        if (clipsContent(node)) {
          const clip = `clip-${ctx.clipCount++}`;
          ctx.defs.push(`<clipPath id="${clip}"><rect width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(rx)}"/></clipPath>`);
          parts.push(`<g transform="translate(${fmt(x)}, ${fmt(y)})" clip-path="url(#${clip})">${children}</g>`);
        } else {
          parts.push(`<g transform="translate(${fmt(x)}, ${fmt(y)})">${children}</g>`);
        }
      }
      break;
    }
    case "ellipse":
      parts.push(`<ellipse cx="${fmt(x + w / 2)}" cy="${fmt(y + h / 2)}" rx="${fmt(w / 2)}" ry="${fmt(h / 2)}" fill="${escapeXml(fill)}"${stroke}${shadow}/>`);
      break;
    case "text":
      parts.push(renderText(node, entry, ox, oy, ctx));
      break;
    case "icon": {
      const icon = renderIcon(node, entry, ox, oy, ctx);
      if (icon) parts.push(icon);
      break;
    }
    case "image": {
      const image = imageOf(ctx.doc, node);
      if (fill !== "none" || stroke || !image) parts.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(rx)}" fill="${escapeXml(fill)}"${stroke}${shadow}/>`);
      if (image) parts.push(imageMarkup(node, image, x, y, w, h, ctx));
      else {
        const size = Math.max(11, Math.min(14, w / 12, h / 8));
        parts.push(`<text x="${fmt(x + w / 2)}" y="${fmt(y + h / 2 + size * 0.35)}" font-size="${fmt(size)}" font-weight="500" fill="#8A8F9A" text-anchor="middle">Image</text>`);
      }
      break;
    }
    default: {
      const image = imageOf(ctx.doc, node);
      if (fill !== "none" || stroke || !image) parts.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(rx)}" fill="${escapeXml(fill)}"${stroke}${shadow}/>`);
      if (image) parts.push(imageMarkup(node, image, x, y, w, h, ctx));
      break;
    }
  }

  if (node.type !== "frame" && node.children.length > 0) {
    parts.push(`<g transform="translate(${fmt(x)}, ${fmt(y)})">${node.children.map((child) => renderNode(child, ctx, entry.x, entry.y)).join("")}</g>`);
  }

  if (parts.length === 0) return "";
  const opacity = node.opacity < 1 ? ` opacity="${fmt(node.opacity)}"` : "";
  return `<g${opacity}>${parts.join("")}</g>`;
}

// ------------------------------------------------------------ sheet

/**
 * Draws the given frames next to each other, each under its title. One frame
 * without a title is just that mock; all states of a screen become one sheet.
 */
export interface MockSheetColumn {
  entry: LayoutEntry;
  title?: string;
  titleHeight: number;
  width: number;
}

export interface MockSheetLayout {
  layout: Map<string, LayoutEntry>;
  columns: MockSheetColumn[];
  width: number;
  height: number;
  padding: number;
  gap: number;
  background: string;
  titleColor: string;
  titleFontSize: number;
  titleGap: number;
}

/** Shared sheet geometry for SVG and PNG exports: frames side by side, each under its title. */
export function mockSheetLayout(doc: DesignDoc, frames: MockFrameRef[], options: MockImageOptions = {}): MockSheetLayout {
  const gap = options.gap ?? 32;
  const padding = options.padding ?? 24;
  const background = options.background ?? "#F4F5F7";
  const titleColor = options.titleColor ?? "#1A1C22";
  const titleFontSize = options.titleFontSize ?? 13;
  const titleGap = options.titleGap ?? 8;
  const layout = computeLayout(doc);
  const columns = frames.flatMap((ref) => {
    const entry = layout.get(ref.frameId);
    if (!entry || entry.node.type !== "frame") return [];
    const titleHeight = ref.title ? titleFontSize + titleGap : 0;
    const width = Math.max(entry.w, ref.title ? estimateTextWidth(ref.title, titleFontSize, 600) : 0);
    return [{ entry, title: ref.title, titleHeight, width }];
  });
  const contentWidth = columns.reduce((sum, column) => sum + column.width, 0) + gap * Math.max(0, columns.length - 1);
  const contentHeight = columns.reduce((max, column) => Math.max(max, column.titleHeight + column.entry.h), 0);
  return {
    layout,
    columns,
    width: Math.max(1, padding * 2 + contentWidth),
    height: Math.max(1, padding * 2 + contentHeight),
    padding,
    gap,
    background,
    titleColor,
    titleFontSize,
    titleGap,
  };
}

export interface MockScreenOptions {
  screen?: string;
  state?: string;
  titles?: boolean;
}

/** Picks the frames of a screen or state for a mock export, with readable errors. */
export function mockFramesFor(doc: DesignDoc, options: MockScreenOptions = {}, defaultTitles = true): MockFrameRef[] {
  const report = readFlow(doc);
  const screens = options.screen ? report.screens.filter((screen) => screen.id === options.screen) : report.screens;
  if (screens.length === 0) {
    throw new Error(`no screen "${options.screen}" (have: ${report.screens.map((screen) => screen.id).join(", ") || "none"})`);
  }
  const titles = options.titles ?? defaultTitles;
  const frames = screens.flatMap((screen) =>
    screen.states
      .filter((state) => !options.state || state.name === options.state)
      .flatMap((state) =>
        state.frameIds.map((frameId, index) => ({
          frameId,
          title:
            !titles
              ? undefined
              : `${screens.length > 1 || screen.states.length > 1 ? `${screen.id} · ` : ""}${state.name}${state.frameIds.length > 1 ? ` ${index + 1}` : ""}`,
        })),
      ),
  );
  if (frames.length === 0) {
    throw new Error(`screen "${screens[0].id}" has no state "${options.state}" (have: ${screens[0].states.map((state) => state.name).join(", ")})`);
  }
  return frames;
}

export function renderMockImage(doc: DesignDoc, frames: MockFrameRef[], options: MockImageOptions = {}): MockImage {
  const sheet = mockSheetLayout(doc, frames, options);
  const { layout, columns } = sheet;
  const ctx: RenderContext = { doc, layout, defs: [], clipCount: 0 };
  const groups: string[] = [];
  let cursor = sheet.padding;
  for (const column of columns) {
    const title = column.title
      ? `<text x="0" y="${fmt(sheet.titleFontSize)}" font-size="${fmt(sheet.titleFontSize)}" font-weight="600" fill="${escapeXml(sheet.titleColor)}">${escapeXml(column.title)}</text>`
      : "";
    const frame = renderNode(column.entry.node, ctx, column.entry.x, column.entry.y);
    groups.push(`<g transform="translate(${fmt(cursor)}, ${fmt(sheet.padding)})">${title}<g transform="translate(0, ${fmt(column.titleHeight)})">${frame}</g></g>`);
    cursor += column.width + sheet.gap;
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(sheet.width)}" height="${fmt(sheet.height)}" viewBox="0 0 ${fmt(sheet.width)} ${fmt(sheet.height)}" font-family='${FONT}'>`,
    `<rect width="100%" height="100%" fill="${escapeXml(sheet.background)}"/>`,
    ctx.defs.length > 0 ? `<defs>${ctx.defs.join("")}</defs>` : "",
    ...groups,
    `</svg>`,
  ].join("");

  return { svg, width: sheet.width, height: sheet.height, frameCount: columns.length };
}

