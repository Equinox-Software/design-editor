// Places children in a grid of equal columns.

import type { DesignNode } from "../../../src/core/design/model.ts";
import { attrPrimitive, type Primitive, primitiveRaw } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import { readObjectExpression } from "../jsx/objects.ts";
import type { JsxChild, JsxElement } from "../jsx/tree.ts";
import type { BoxStyle } from "../style/box-style.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { alignedOffset, type LayoutResult, renderChild } from "./lines.ts";
import { isWhitespaceChild } from "./measure.ts";

const BREAKPOINTS: Array<[string, number]> = [
  ["xs", 0],
  ["sm", 600],
  ["md", 900],
  ["lg", 1200],
  ["xl", 1536],
];

const wholeNumber = (value: Primitive | undefined): number | undefined =>
  typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : undefined;

/** The columns an item asks for on a screen: `size={6}`, `xs={12} md={4}`, `size={{ xs: 12 }}` or `col-span-2`. */
function gridSpanOf(element: JsxElement, columns: number, ctx: RenderContext, defaultSpan: number): number {
  const classSpan = boxStyleOf(element, ctx).classes.flatMap((token) => /^col-span-(\d+)$/.exec(token)?.[1] ?? [])[0];
  if (classSpan !== undefined) return Math.max(1, Math.min(columns, Number(classSpan)));
  const { size } = element.attrs;
  const sizes = (size?.kind === "raw" ? readObjectExpression(size.text) : null) ?? {};
  const spans = BREAKPOINTS.flatMap(([name, from]) => {
    const own = sizes[name] ? primitiveRaw(sizes[name]) : undefined;
    const span = typeof own === "number" ? own : wholeNumber(attrPrimitive(element.attrs[name]));
    return span === undefined ? [] : [{ from, span }];
  });
  const fitting = spans.findLast(({ from }) => ctx.screenWidth >= from)?.span ?? wholeNumber(attrPrimitive(size));
  const span = fitting ?? spans[0]?.span ?? defaultSpan;
  return Math.max(1, Math.min(columns, Math.round(span)));
}

export interface GridOptions {
  columns: number;
  /** Columns of an item that does not say. */
  defaultSpan: number;
  gap: number;
  align?: BoxStyle["align"];
}

interface GridItem {
  child: JsxChild;
  /** The column it starts in, and how many it covers. */
  column: number;
  span: number;
}

/** Fills one line after the other. */
function gridLines(items: JsxChild[], columns: number, ctx: RenderContext, defaultSpan: number): GridItem[][] {
  const lines: GridItem[][] = [];
  let used = columns;
  for (const child of items) {
    if (isWhitespaceChild(child) || (child.kind === "element" && boxStyleOf(child, ctx).hidden)) continue;
    const span = child.kind === "element" ? gridSpanOf(child, columns, ctx, defaultSpan) : 1;
    if (used + span > columns) {
      lines.push([]);
      used = 0;
    }
    lines.at(-1)!.push({ child, column: used, span });
    used += span;
  }
  return lines;
}

export function layoutGrid(items: JsxChild[], innerWidth: number, ctx: RenderContext, options: GridOptions): LayoutResult {
  const { gap, align = "start" } = options;
  const columns = Math.max(1, Math.round(options.columns));
  const columnWidth = Math.max(1, (innerWidth - gap * (columns - 1)) / columns);
  const children: DesignNode[] = [];
  let y = 0;
  for (const line of gridLines(items, columns, ctx, options.defaultSpan)) {
    const drawn = line.flatMap(({ child, column, span }) => {
      const node = renderChild(child, columnWidth * span + gap * (span - 1), ctx);
      return node ? [Object.assign(node, { x: Math.round(column * (columnWidth + gap)) })] : [];
    });
    if (drawn.length === 0) continue;
    const height = Math.max(...drawn.map((node) => node.h));
    for (const node of drawn) node.y = Math.round(y + alignedOffset(align, height, node.h));
    children.push(...drawn);
    y += height + gap;
  }
  return { children, height: Math.max(0, y - gap) };
}
