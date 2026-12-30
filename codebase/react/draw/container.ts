// Draws an element with children as a box around them.

import { type Border, type BoxShadow, createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { humanize } from "../../../src/core/jsonforms/schema.ts";
import type { RenderContext } from "../context.ts";
import type { JsxChild, JsxElement } from "../jsx/tree.ts";
import { type BoxStyle, faded } from "../style/box-style.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { stringAttrText } from "../texts.ts";
import { layoutGrid } from "./grid.ts";
import { layoutColumn, type LayoutResult, layoutRow } from "./lines.ts";

export interface ContainerOptions {
  name?: string;
  component?: string;
  dir?: "row" | "column";
  gap?: number;
  pad?: number | [number, number, number, number];
  fill?: string;
  border?: Border | null;
  shadow?: BoxShadow | null;
  radius?: number;
  align?: BoxStyle["align"];
  justify?: BoxStyle["justify"];
  minHeight?: number;
  childContext?: Partial<RenderContext>;
  children?: JsxChild[];
}

function padTuple(value: number | [number, number, number, number] | undefined): [number, number, number, number] | undefined {
  if (value === undefined) return undefined;
  return typeof value === "number" ? [value, value, value, value] : [...value];
}

function layoutChildren(element: JsxElement, innerWidth: number, ctx: RenderContext, style: BoxStyle, options: ContainerOptions): LayoutResult {
  const items = options.children ?? element.children;
  const gap = style.gap ?? options.gap ?? 8;
  const align = style.align ?? options.align;
  if (style.grid) {
    const columns = style.columns ?? (element.tag === "Grid" ? 12 : 1);
    return layoutGrid(items, innerWidth, ctx, { columns, defaultSpan: element.tag === "Grid" ? columns : 1, gap, align });
  }
  if ((style.dir ?? options.dir) === "row") return layoutRow(items, innerWidth, ctx, { gap, align, justify: style.justify ?? options.justify });
  return layoutColumn(items, innerWidth, ctx, style, gap);
}

export function renderContainer(element: JsxElement, width: number, ctx: RenderContext, options: ContainerOptions = {}): DesignNode | null {
  const { fill: ownFill, border: ownBorder, shadow: ownShadow, radius: ownRadius, minHeight = 0, component } = options;
  const base = { pad: padTuple(options.pad), fill: ownFill, border: ownBorder, shadow: ownShadow, radius: ownRadius };
  const style = boxStyleOf(element, ctx, base);
  if (style.hidden) return null;
  const { pad, fill = "none", border = null, shadow = null, radius = 0 } = style;
  const w = Math.max(1, Math.round(width));
  const innerWidth = Math.max(1, w - pad[1] - pad[3]);
  const { children, height: contentHeight } = layoutChildren(element, innerWidth, { ...ctx, ...options.childContext, depth: ctx.depth + 1 }, style, options);

  const isVisible =
    fill !== "none" || border || shadow || radius > 0 || pad.some((side) => side > 0) || component || minHeight > 0 || style.height !== undefined;
  if (children.length === 0 && !isVisible) return null;
  const naturalHeight = pad[0] + contentHeight + pad[2];
  const height = Math.max(naturalHeight, style.height ?? minHeight);
  const top = pad[0] + Math.floor((height - naturalHeight) / 2);
  for (const child of children) {
    child.x += pad[3];
    child.y += top;
  }
  const node = createNode("frame", {
    name: stringAttrText(element, ctx, "aria-label") ?? options.name ?? (element.tag ? humanize(element.tag) : "Group"),
    x: 0,
    y: 0,
    w,
    h: Math.max(1, Math.round(height)),
    fill,
    radius,
    border,
    shadow: shadow ?? undefined,
    ...(component ? { component } : {}),
    children,
  });
  return faded(node, style);
}
