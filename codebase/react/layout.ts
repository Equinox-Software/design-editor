// Places children in columns, rows and grids.

import { type Border, type BoxShadow, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { humanize } from "../../src/core/jsonforms/schema.ts";
import { type JsxChild, type JsxElement, readObjectExpression } from "./jsx-tree.ts";
import { attrPrimitive, cleanInline, copyContext, primitiveRaw, type RenderContext, stringAttrText, valueToString } from "./context.ts";
import { columnWidthFor, isWhitespaceChild, type LayoutResult, naturalWidthOfChild, naturalWidthOfElement } from "./measure.ts";
import { type BoxStyle, boxStyleOf } from "./style.ts";
import { makeText } from "./text.ts";

function renderChild(child: JsxChild, width: number, ctx: RenderContext): DesignNode | null {
  if (child.kind === "text") {
    const text = cleanInline(child.value);
    if (!text) return null;
    return makeText(text, width, ctx.fontSize ?? 16, ctx.fontWeight ?? 400, ctx.color ?? ctx.theme.text, ctx.align ?? "left");
  }
  if (child.kind === "expr") {
    if (child.value.kind === "jsx") return ctx.draw(child.value.node, width, ctx);
    if (child.value.kind === "ident") {
      const resolved = ctx.values[child.value.name];
      if (resolved?.kind === "jsx") return ctx.draw(resolved.node, width, ctx);
    }
    const text = valueToString(child.value, ctx, true);
    if (text === undefined) return null;
    const cleaned = cleanInline(text);
    if (!cleaned) return null;
    return makeText(cleaned, width, ctx.fontSize ?? 16, ctx.fontWeight ?? 400, ctx.color ?? ctx.theme.text, ctx.align ?? "left");
  }
  return ctx.draw(child, width, ctx);
}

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
    const offset = style.align === "center" ? (innerWidth - node.w) / 2 : style.align === "end" ? innerWidth - node.w : 0;
    node.x = Math.round(Math.max(0, offset));
    node.y = Math.round(y);
    nodes.push(node);
    y += node.h;
  }
  return { children: nodes, height: y, width: innerWidth };
}

interface RowPlan {
  child: JsxChild;
  fixed?: number;
  weight?: number;
  style?: BoxStyle;
}

function planRowItem(child: JsxChild, innerWidth: number, ctx: RenderContext): RowPlan | null {
  if (isWhitespaceChild(child)) return null;
  if (child.kind === "element") {
    const style = boxStyleOf(child, ctx);
    if (style.hidden) return null;
    if (style.widthPercent !== undefined && style.width === undefined) {
      const width = Math.min(innerWidth, (innerWidth * style.widthPercent) / 100);
      return { child, fixed: Math.max(1, width), style };
    }
    if (style.width !== undefined) return { child, fixed: Math.max(1, Math.min(innerWidth, style.width)), style };
    if (style.flex !== undefined) {
      if (style.flex > 0) return { child, weight: style.flex, style };
      const natural = naturalWidthOfElement(child, ctx, style);
      if (natural !== null) return { child, fixed: Math.min(innerWidth, Math.max(1, natural)), style };
      return { child, weight: 1, style };
    }
    if (style.fullWidth) return { child, weight: 1, style };
    const natural = naturalWidthOfElement(child, ctx, style);
    if (natural !== null) return { child, fixed: Math.min(innerWidth, Math.max(1, natural)), style };
    return { child, weight: 1, style };
  }
  const natural = naturalWidthOfChild(child, ctx);
  if (natural === null) return null;
  if (natural <= 0) return null;
  return { child, fixed: natural };
}

function layoutRow(
  items: JsxChild[],
  innerWidth: number,
  ctx: RenderContext,
  style: BoxStyle,
  defaultGap: number,
  defaultAlign?: BoxStyle["align"],
  defaultJustify?: BoxStyle["justify"],
): LayoutResult {
  const plans = items.map((item) => planRowItem(item, innerWidth, ctx)).filter((plan): plan is RowPlan => plan !== null);
  if (plans.length === 0) return { children: [], height: 0, width: innerWidth };
  const gap = style.gap ?? defaultGap;
  const available = Math.max(1, innerWidth - gap * (plans.length - 1));
  let fixedTotal = plans.reduce((sum, plan) => sum + (plan.fixed ?? 0), 0);
  const flexPlans = plans.filter((plan) => plan.weight !== undefined && plan.weight > 0);
  if (fixedTotal > available) {
    const scale = available / fixedTotal;
    for (const plan of plans)
      if (plan.fixed !== undefined) {
        plan.fixed = Math.max(1, plan.fixed * scale);
      }
    fixedTotal = plans.reduce((sum, plan) => sum + (plan.fixed ?? 0), 0);
  }
  const remaining = Math.max(0, available - fixedTotal);
  const totalWeight = flexPlans.reduce((sum, plan) => sum + (plan.weight ?? 1), 0);
  const widths = plans.map((plan) => {
    if (plan.fixed !== undefined) return plan.fixed;
    if (totalWeight <= 0) return 1;
    return Math.max(1, (remaining * (plan.weight ?? 1)) / totalWeight);
  });
  const rendered: DesignNode[] = [];
  for (let index = 0; index < plans.length; index += 1) {
    const node = renderChild(plans[index].child, widths[index], ctx);
    if (node) rendered.push(node);
  }
  if (rendered.length === 0) return { children: [], height: 0, width: innerWidth };
  const total = rendered.reduce((sum, node) => sum + node.w, 0) + gap * (rendered.length - 1);
  const leftover = Math.max(0, innerWidth - total);
  const justify = style.justify ?? defaultJustify ?? "start";
  let x = justify === "center" ? leftover / 2 : justify === "end" ? leftover : 0;
  const extraGap = justify === "between" && rendered.length > 1 ? leftover / (rendered.length - 1) : 0;
  const height = Math.max(...rendered.map((node) => node.h));
  const align = style.align ?? defaultAlign ?? "center";
  for (const node of rendered) {
    const y = align === "center" ? (height - node.h) / 2 : align === "end" ? height - node.h : 0;
    node.x = Math.round(x);
    node.y = Math.round(y);
    x += node.w + gap + extraGap;
  }
  return { children: rendered, height, width: innerWidth };
}

const BREAKPOINTS: Array<[string, number]> = [
  ["xs", 0],
  ["sm", 600],
  ["md", 900],
  ["lg", 1200],
  ["xl", 1536],
];

function gridSpanOf(element: JsxElement, columns: number, ctx: RenderContext, defaultSpan: number): number {
  const style = boxStyleOf(element, ctx);
  for (const token of style.classes) {
    const match = token.match(/^col-span-(\d+)$/);
    if (match) return Math.max(1, Math.min(columns, Number(match[1])));
  }
  const entries: Record<string, number> = {};
  for (const [name] of BREAKPOINTS) {
    const value = attrPrimitive(element.attrs[name]);
    const number = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : undefined;
    if (number !== undefined) entries[name] = number;
  }
  let direct: number | undefined;
  const sizeAttr = element.attrs.size;
  if (sizeAttr) {
    const primitive = attrPrimitive(sizeAttr);
    if (typeof primitive === "number") direct = primitive;
    else if (typeof primitive === "string" && /^\d+$/.test(primitive)) direct = Number(primitive);
    else if (sizeAttr.kind === "raw") {
      const map = readObjectExpression(sizeAttr.text);
      if (map) {
        for (const [name] of BREAKPOINTS) {
          const raw = map[name];
          if (!raw) continue;
          const value = primitiveRaw(raw);
          if (typeof value === "number") entries[name] = value;
        }
      }
    }
  }
  let chosen: number | undefined = direct;
  for (const [name, min] of BREAKPOINTS) if (ctx.screenWidth >= min && entries[name] !== undefined) chosen = entries[name];
  if (chosen === undefined) {
    for (const [name] of BREAKPOINTS) {
      if (entries[name] !== undefined) {
        chosen = entries[name];
        break;
      }
    }
  }
  const span = chosen ?? defaultSpan;
  return Math.max(1, Math.min(columns, Math.round(span)));
}

function layoutGrid(
  items: JsxChild[],
  innerWidth: number,
  ctx: RenderContext,
  style: BoxStyle,
  columns: number,
  defaultSpan: number,
  defaultGap: number,
  defaultAlign?: BoxStyle["align"],
): LayoutResult {
  const gap = style.gap ?? defaultGap;
  const cols = Math.max(1, Math.round(columns));
  const colWidth = Math.max(1, (innerWidth - gap * (cols - 1)) / cols);
  const entries: Array<{ child: JsxChild; span: number; width: number }> = [];
  for (const child of items) {
    if (isWhitespaceChild(child)) continue;
    if (child.kind === "element") {
      const childStyle = boxStyleOf(child, ctx);
      if (childStyle.hidden) continue;
      const span = gridSpanOf(child, cols, ctx, defaultSpan);
      entries.push({ child, span, width: colWidth * span + gap * (span - 1) });
    } else {
      entries.push({ child, span: 1, width: colWidth });
    }
  }
  if (entries.length === 0) return { children: [], height: 0, width: innerWidth };
  const nodes: DesignNode[] = [];
  const align = style.align ?? defaultAlign ?? "start";
  let y = 0;
  let line: Array<{ child: JsxChild; span: number; width: number; x: number }> = [];
  let used = 0;
  const flush = (): void => {
    if (line.length === 0) return;
    const rendered: Array<{ node: DesignNode; x: number }> = [];
    for (const entry of line) {
      const node = renderChild(entry.child, entry.width, ctx);
      if (node) rendered.push({ node, x: entry.x });
    }
    if (rendered.length > 0) {
      const lineHeight = Math.max(...rendered.map((entry) => entry.node.h));
      for (const entry of rendered) {
        entry.node.x = Math.round(entry.x);
        entry.node.y = Math.round(y + (align === "center" ? (lineHeight - entry.node.h) / 2 : align === "end" ? lineHeight - entry.node.h : 0));
        nodes.push(entry.node);
      }
      y += lineHeight + gap;
    }
    line = [];
    used = 0;
  };
  for (const entry of entries) {
    const span = Math.min(entry.span, cols);
    if (used > 0 && used + span > cols) flush();
    line.push({ ...entry, span, x: used * (colWidth + gap) });
    used += span;
    if (used >= cols) flush();
  }
  flush();
  return { children: nodes, height: nodes.length > 0 ? Math.max(0, y - gap) : 0, width: innerWidth };
}

// ------------------------------------------------------------ containers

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
  defaultSpan?: number;
  grid?: boolean;
}

function padTuple(value: number | [number, number, number, number] | undefined): [number, number, number, number] | undefined {
  if (value === undefined) return undefined;
  return typeof value === "number" ? [value, value, value, value] : [...value];
}

export function renderContainer(element: JsxElement, width: number, ctx: RenderContext, options: ContainerOptions = {}): DesignNode | null {
  const base: Partial<BoxStyle> = {
    pad: padTuple(options.pad),
    fill: options.fill,
    border: options.border,
    shadow: options.shadow,
    radius: options.radius,
    fullWidth: false,
  };
  const style = boxStyleOf(element, ctx, base);
  if (style.hidden) return null;
  const w = Math.max(1, Math.round(width));
  const pad = style.pad;
  const innerWidth = Math.max(1, w - pad[1] - pad[3]);
  const childCtx = options.childContext ? copyContext(ctx, { ...options.childContext, depth: ctx.depth + 1 }) : copyContext(ctx, { depth: ctx.depth + 1 });
  const items = options.children ?? element.children;
  const gap = style.gap ?? options.gap ?? 8;
  let layout: LayoutResult;
  if (style.grid) {
    const isMuiGrid = element.tag === "Grid";
    const columns = style.columns ?? (isMuiGrid ? 12 : 1);
    layout = layoutGrid(items, innerWidth, childCtx, style, columns, options.defaultSpan ?? (isMuiGrid ? columns : 1), gap, options.align);
  } else {
    const dir = style.dir ?? options.dir ?? "column";
    layout =
      dir === "row"
        ? layoutRow(items, innerWidth, childCtx, style, gap, options.align, options.justify)
        : layoutColumn(items, innerWidth, childCtx, style, gap);
  }
  const naturalHeight = pad[0] + layout.height + pad[2];
  const minHeight = options.minHeight ?? 0;
  const height = style.height !== undefined ? Math.max(style.height, naturalHeight) : Math.max(naturalHeight, minHeight);
  const extraTop = height > naturalHeight ? Math.floor((height - naturalHeight) / 2) : 0;
  const fill = style.fill ?? options.fill ?? "none";
  const border = style.border !== undefined ? style.border : (options.border ?? null);
  const shadow = style.shadow !== undefined ? style.shadow : (options.shadow ?? null);
  const radius = style.radius ?? options.radius ?? 0;
  const hasVisual =
    (fill !== "none" && fill !== undefined) ||
    Boolean(border) ||
    Boolean(shadow) ||
    radius > 0 ||
    style.height !== undefined ||
    pad.some((value) => value > 0) ||
    Boolean(options.component) ||
    minHeight > 0;
  if (layout.children.length === 0 && !hasVisual) return null;
  for (const child of layout.children) {
    child.x += pad[3];
    child.y += pad[0] + extraTop;
  }
  const name = stringAttrText(element, ctx, "aria-label") ?? options.name ?? (element.tag ? humanize(element.tag) : "Group");
  const node = createNode("frame", {
    name,
    x: 0,
    y: 0,
    w,
    h: Math.max(1, Math.round(height)),
    fill,
    radius,
    border,
    shadow: shadow ?? undefined,
    ...(options.component ? { component: options.component } : {}),
    children: layout.children,
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}
