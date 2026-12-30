// Places children below each other and side by side.

import type { DesignNode } from "../../../src/core/design/model.ts";
import type { RenderContext } from "../context.ts";
import type { JsxChild } from "../jsx/tree.ts";
import type { BoxStyle } from "../style/box-style.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { cleanInline, valueToString } from "../texts.ts";
import { columnWidthFor, isWhitespaceChild, naturalWidthOfChild, naturalWidthOfElement } from "./measure.ts";
import { makeText } from "./text.ts";

export interface LayoutResult {
  children: DesignNode[];
  height: number;
}

function renderText(raw: string | undefined, width: number, ctx: RenderContext): DesignNode | null {
  const text = cleanInline(raw ?? "");
  return text ? makeText(text, width, ctx.fontSize ?? 16, ctx.fontWeight ?? 400, ctx.color ?? ctx.theme.text, ctx.align ?? "left") : null;
}

export function renderChild(child: JsxChild, width: number, ctx: RenderContext): DesignNode | null {
  if (child.kind === "element") return ctx.draw(child, width, ctx);
  if (child.kind === "text") return renderText(child.value, width, ctx);
  const value = (child.value.kind === "ident" ? ctx.values[child.value.name] : undefined) ?? child.value;
  return value.kind === "jsx" ? ctx.draw(value.node, width, ctx) : renderText(valueToString(child.value, ctx), width, ctx);
}

/** Where a child starts in the room it has. */
export const alignedOffset = (align: BoxStyle["align"], room: number, size: number): number =>
  align === "center" ? (room - size) / 2 : align === "end" ? room - size : 0;

export function layoutColumn(items: JsxChild[], innerWidth: number, ctx: RenderContext, style: BoxStyle, defaultGap: number): LayoutResult {
  const nodes: DesignNode[] = [];
  const gap = style.gap ?? defaultGap;
  let y = 0;
  for (const item of items) {
    if (isWhitespaceChild(item)) continue;
    const width = columnWidthFor(item, innerWidth, ctx, style.align);
    if (width <= 0) continue;
    const node = renderChild(item, width, ctx);
    if (!node) continue;
    if (nodes.length > 0) y += gap;
    node.x = Math.round(Math.max(0, alignedOffset(style.align, innerWidth, node.w)));
    node.y = Math.round(y);
    nodes.push(node);
    y += node.h;
  }
  return { children: nodes, height: y };
}

interface RowPlan {
  child: JsxChild;
  /** Either a width of its own, or a share of what the others leave. */
  fixed?: number;
  weight?: number;
}

function planRowItem(child: JsxChild, innerWidth: number, ctx: RenderContext): RowPlan | null {
  if (isWhitespaceChild(child)) return null;
  if (child.kind !== "element") {
    const natural = naturalWidthOfChild(child, ctx);
    return natural === null || natural <= 0 ? null : { child, fixed: natural };
  }
  const style = boxStyleOf(child, ctx);
  if (style.hidden) return null;
  const within = (width: number): RowPlan => ({ child, fixed: Math.max(1, Math.min(innerWidth, width)) });
  if (style.width !== undefined) return within(style.width);
  if (style.widthPercent !== undefined) return within((innerWidth * style.widthPercent) / 100);
  if (style.flex !== undefined && style.flex > 0) return { child, weight: style.flex };
  const natural = style.fullWidth && style.flex === undefined ? null : naturalWidthOfElement(child, ctx, style);
  return natural === null ? { child, weight: 1 } : within(natural);
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/** Shrinks fixed widths that do not fit and divides the rest by weight. */
function rowWidths(plans: RowPlan[], available: number): number[] {
  const wanted = sum(plans.map((plan) => plan.fixed ?? 0));
  const scale = wanted > available ? available / wanted : 1;
  const fixed = plans.map((plan) => (plan.fixed === undefined ? 0 : scale < 1 ? Math.max(1, plan.fixed * scale) : plan.fixed));
  const remaining = Math.max(0, available - sum(fixed));
  const weights = sum(plans.map((plan) => plan.weight ?? 0));
  return plans.map(({ weight }, index) => (weight === undefined ? fixed[index] : Math.max(1, (remaining * weight) / weights)));
}

export interface LineOptions {
  gap: number;
  align?: BoxStyle["align"];
  justify?: BoxStyle["justify"];
}

export function layoutRow(items: JsxChild[], innerWidth: number, ctx: RenderContext, { gap, align = "center", justify = "start" }: LineOptions): LayoutResult {
  const plans = items.flatMap((item) => planRowItem(item, innerWidth, ctx) ?? []);
  const widths = rowWidths(plans, Math.max(1, innerWidth - gap * (plans.length - 1)));
  const children = plans.flatMap(({ child }, index) => renderChild(child, widths[index], ctx) ?? []);
  if (children.length === 0) return { children, height: 0 };
  const leftover = Math.max(0, innerWidth - sum(children.map((node) => node.w)) - gap * (children.length - 1));
  const between = justify === "between" && children.length > 1 ? leftover / (children.length - 1) : 0;
  const height = Math.max(...children.map((node) => node.h));
  let x = justify === "center" ? leftover / 2 : justify === "end" ? leftover : 0;
  for (const node of children) {
    node.x = Math.round(x);
    node.y = Math.round(alignedOffset(align, height, node.h));
    x += node.w + gap + between;
  }
  return { children, height };
}
