// Image export of mocks: a screen frame, or several states of one, as a
// standalone SVG. Pure data in, string out - the browser rasterizes it to a
// PNG for download, the MCP server hands it to an agent as text.

import type { DesignDoc } from "../../core/design/model.ts";
import { createNode } from "../../core/design/model.ts";
import { computeLayout, type LayoutEntry } from "../../core/geometry/layout.ts";
import { FONT_STACK } from "../../core/design/fonts.ts";
import { estimateTextWidth } from "../../core/design/text-metrics.ts";
import { type MockPin, type MockFrameRef, type MockImageOptions, mockSheetLayout } from "./mock-sheet.ts";
import { fmt, escapeXml } from "./xml.ts";
import type { RenderContext } from "./render-context.ts";
import { renderNode } from "./svg-node.ts";

export interface MockImage {
  svg: string;
  width: number;
  height: number;
  /** Frames that were found and drawn. */
  frameCount: number;
}

const PIN_RADIUS = 11;

const isNear = (box: LayoutEntry, { x, y }: MockPin): boolean =>
  x >= box.x - 2 * PIN_RADIUS && x <= box.x + box.w + 2 * PIN_RADIUS && y >= box.y - 2 * PIN_RADIUS && y <= box.y + box.h + 2 * PIN_RADIUS;

/** A numbered dot at the point, moved inside the box when it hangs over the edge. */
function renderPin({ x, y, label, isMuted }: MockPin, box: LayoutEntry): string {
  const inside = (value: number, size: number): number => Math.min(Math.max(value, PIN_RADIUS + 1), Math.max(PIN_RADIUS + 1, size - PIN_RADIUS - 1));
  const cx = fmt(inside(x - box.x, box.w));
  const cy = fmt(inside(y - box.y, box.h));
  return `<circle cx="${cx}" cy="${cy}" r="${PIN_RADIUS}" fill="${isMuted ? "#DCD9D0" : "#F2B84B"}" stroke="#FFFFFF" stroke-width="2"/><text x="${cx}" y="${cy}" dy="0.36em" font-size="11" font-weight="700" fill="#1B1B1A" text-anchor="middle">${escapeXml(label)}</text>`;
}

/**
 * Draws the given frames next to each other, each under its title. One frame
 * without a title is just that mock; all states of a screen become one sheet.
 */
export function renderMockImage(doc: DesignDoc, frames: MockFrameRef[], options: MockImageOptions = {}): MockImage {
  const sheet = mockSheetLayout(doc, frames, options);
  const { layout, columns } = sheet;
  const ctx: RenderContext = { doc, layout, defs: [], look: options.look ?? "design", textWidth: options.textWidth ?? estimateTextWidth };
  const groups: string[] = [];
  let cursor = sheet.padding;
  for (const column of columns) {
    const title = column.title
      ? `<text x="0" y="${fmt(sheet.titleFontSize)}" font-size="${fmt(sheet.titleFontSize)}" font-weight="600" fill="${escapeXml(sheet.titleColor)}">${escapeXml(column.title)}</text>`
      : "";
    const { entry } = column;
    const frame = renderNode(entry.node, ctx, entry.x, entry.y);
    const pins = (options.pins ?? [])
      .filter((pin) => isNear(entry, pin))
      .map((pin) => renderPin(pin, entry))
      .join("");
    groups.push(
      `<g transform="translate(${fmt(cursor)}, ${fmt(sheet.padding)})">${title}<g transform="translate(0, ${fmt(column.titleHeight)})">${frame}${pins}</g></g>`,
    );
    cursor += column.width + sheet.gap;
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(sheet.width)}" height="${fmt(sheet.height)}" viewBox="0 0 ${fmt(sheet.width)} ${fmt(sheet.height)}" font-family='${FONT_STACK}'>`,
    `<rect width="100%" height="100%" fill="${escapeXml(sheet.background)}"/>`,
    ctx.defs.length > 0 ? `<defs>${ctx.defs.join("")}</defs>` : "",
    ...groups,
    `</svg>`,
  ].join("");

  return { svg, width: sheet.width, height: sheet.height, frameCount: columns.length };
}

/** Draws layers as they lie to each other, without anything around them. */
export function renderLayersImage(doc: DesignDoc, ids: readonly string[], options: Pick<MockImageOptions, "look"> = {}): MockImage {
  const layout = computeLayout(doc);
  const entries = ids.flatMap((id) => layout.get(id) ?? []);
  const x = Math.min(...entries.map((entry) => entry.x));
  const y = Math.min(...entries.map((entry) => entry.y));
  const sheet = createNode("frame", {
    name: "Layers",
    fill: "none",
    w: Math.max(...entries.map((entry) => entry.x + entry.w)) - x,
    h: Math.max(...entries.map((entry) => entry.y + entry.h)) - y,
    children: entries.map((entry) => ({ ...entry.node, x: entry.x - x, y: entry.y - y, w: entry.w, h: entry.h })),
  });
  return renderMockImage({ ...doc, root: [sheet] }, [{ frameId: sheet.id }], { ...options, padding: 0, background: "none" });
}
