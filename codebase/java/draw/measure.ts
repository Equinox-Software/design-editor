// Sizes and places the widgets of a page the way SWT's layouts do.

import { SWT } from "../swt.ts";
import { BUTTON_HEIGHT, FIELD_HEIGHT, type GridData, gridData, type GridLayout, layoutOf, type Widget } from "../widgets.ts";
import { type Cell, cellsOf, shrink, shrinkGrabbing, spread, sum, trackRoom, trackStart } from "./grid.ts";
import { has, isMultiline, isToggle, textHeight, textWidth } from "./widget-text.ts";

/** Distance Android keeps above and below the face of a button. */
export const BUTTON_INSET = 6;
/** Width of a checkbox or radio button with the gap before its text. */
export const TOGGLE = 32;
const SCROLLBAR = 10;

export interface Size {
  w: number;
  h: number;
}
export interface Box extends Size {
  x: number;
  y: number;
}
export interface Arrangement {
  size: Size;
  boxes: Map<Widget, Box>;
}

const DEFAULT_DATA = gridData(false);
/** Without a layout SWT gives children no size at all; a plain column shows what is there. */
const PLAIN = layoutOf("grid", 0);

const dataOf = (widget: Widget): GridData => widget.gridData ?? DEFAULT_DATA;

function layoutFor(widget: Widget): GridLayout {
  const layout = widget.layout ?? PLAIN;
  return widget.hasScrollbar ? { ...layout, right: layout.right + SCROLLBAR } : layout;
}

function shownChildren({ layout, children }: Widget): Widget[] {
  if (layout?.kind !== "stack") return children.filter((child) => !dataOf(child).exclude);
  const top = layout.topControl;
  return top ? children.filter((child) => child === top) : children.slice(0, 1);
}

function offset(align: number, free: number): number {
  if (align === SWT.CENTER) return free / 2;
  return align === SWT.END || align === SWT.RIGHT || align === SWT.BOTTOM || align === 3 ? free : 0;
}

/** Measures widgets that do not change any more. */
export class WidgetLayout {
  /** Nested grids ask for the same size over and over, which would multiply with every level. */
  private readonly measured = new WeakMap<Widget, Map<number, Size>>();

  /** The size a widget asks for when it may be at most `width` wide. */
  measure(widget: Widget, width: number): Size {
    const data = dataOf(widget);
    const limit = Math.round(data.width > 0 ? data.width : width);
    let sizes = this.measured.get(widget);
    if (!sizes) this.measured.set(widget, (sizes = new Map()));
    let size = sizes.get(limit);
    if (!size) {
      const natural = this.measureContent(widget, limit);
      size = { w: data.width > 0 ? data.width : natural.w, h: data.height > 0 ? data.height : natural.h };
      sizes.set(limit, size);
    }
    return size;
  }

  private measureContent(widget: Widget, width: number): Size {
    switch (widget.kind) {
      case "label":
        return measureLabel(widget, width);
      case "button":
        return measureButton(widget, width);
      case "text":
        return { w: Math.min(width, 120), h: isMultiline(widget) ? 96 : FIELD_HEIGHT };
      case "combo":
      case "date":
        return { w: Math.min(width, Math.max(104, textWidth(widget) + 60)), h: FIELD_HEIGHT };
      case "image":
        return { w: Math.min(width, widget.picture?.size?.w ?? 48), h: widget.picture?.size?.h ?? 48 };
      case "list":
        return { w: Math.min(width, 200), h: 168 };
      case "progress":
        return { w: Math.min(width, 120), h: 6 };
      default: {
        if (widget.children.length === 0) return { w: 0, h: widget.kind === "canvas" ? 2 : 0 };
        const { size } = this.arrange(widget, width, null);
        return { w: Math.min(width, size.w), h: size.h };
      }
    }
  }

  /** Positions of the children for a given width, and for a given height when there is one. */
  arrange(parent: Widget, width: number, height: number | null): Arrangement {
    const layout = layoutFor(parent);
    const children = shownChildren(parent);
    const inside = Math.max(16, width - layout.left - layout.right);
    if (layout.kind !== "grid") return this.arrangeLine(layout, children, width, height, inside);

    const { cells, rows } = cellsOf(children, layout, dataOf);
    const { widths, natural: naturalW } = this.columnWidths(cells, layout, inside);
    const childWidth = (cell: Cell): number => {
      const room = trackRoom(widths, cell.column, cell.column + cell.span, layout.hGap) - cell.data.indent;
      return cell.data.hAlign === SWT.FILL ? room : Math.min(room, this.measure(cell.widget, room).w);
    };
    const placed = cells.map((cell) => ({ cell, w: childWidth(cell), end: Math.min(rows, cell.row + Math.max(1, cell.data.vSpan)) }));
    const { heights, natural: naturalH } = this.rowHeights(placed, layout, rows, height);

    const boxes = new Map<Widget, Box>();
    for (const { cell, w, end } of placed) {
      const { data, column, row, span, widget } = cell;
      const roomW = trackRoom(widths, column, column + span, layout.hGap) - data.indent;
      const roomH = trackRoom(heights, row, end, layout.vGap) - data.vIndent;
      const h = data.vAlign === SWT.FILL ? roomH : Math.min(roomH, this.measure(widget, w).h);
      boxes.set(widget, {
        x: layout.left + trackStart(widths, column, layout.hGap) + data.indent + offset(data.hAlign, roomW - w),
        y: layout.top + trackStart(heights, row, layout.vGap) + data.vIndent + offset(data.vAlign, roomH - h),
        w,
        h,
      });
    }
    return { size: { w: naturalW, h: naturalH }, boxes };
  }

  /** Widths of the columns, and the width the grid would take by itself. */
  private columnWidths(cells: Cell[], layout: GridLayout, inside: number): { widths: number[]; natural: number } {
    const { columns, hGap } = layout;
    const available = Math.max(16, inside - hGap * (columns - 1));
    const widths = Array.from({ length: columns }, () => 0);
    const grabs = Array.from({ length: columns }, () => false);
    for (const { widget, data, column } of cells.filter(({ span }) => span === 1)) {
      widths[column] = Math.max(widths[column], this.measure(widget, available).w + data.indent);
      if (data.hGrab) grabs[column] = true;
    }
    for (const { widget, data, column, span } of cells.filter((cell) => cell.span > 1)) {
      const last = column + span - 1;
      if (data.hGrab && !grabs.slice(column, last + 1).some(Boolean)) grabs[last] = true;
      const missing = this.measure(widget, inside).w - sum(widths.slice(column, last + 1)) - hGap * (span - 1);
      if (missing > 0) widths[last] += missing;
    }
    if (layout.equal) widths.fill(grabs.some(Boolean) ? available / columns : Math.min(available / columns, Math.max(...widths)));
    shrink(widths, grabs, available);
    const natural = sum(widths) + hGap * (columns - 1) + layout.left + layout.right;
    spread(widths, grabs, available - sum(widths));
    return { widths, natural };
  }

  /** Heights of the rows, fitted to a given height, and the height the grid would take by itself. */
  private rowHeights(
    placed: Array<{ cell: Cell; w: number; end: number }>,
    layout: GridLayout,
    rows: number,
    height: number | null,
  ): { heights: number[]; natural: number } {
    const heights = Array.from({ length: rows }, () => 0);
    const grabs = Array.from({ length: rows }, () => false);
    for (const { cell, w } of placed) {
      const { widget, data, row } = cell;
      const need = this.measure(widget, w).h + data.vIndent;
      if (data.vSpan <= 1) heights[row] = Math.max(heights[row], need);
      if (data.vGrab) grabs[Math.min(rows - 1, row + data.vSpan - 1)] = true;
    }
    for (const { cell, w, end } of placed.filter((entry) => entry.cell.data.vSpan > 1)) {
      const missing = this.measure(cell.widget, w).h - sum(heights.slice(cell.row, end)) - layout.vGap * (end - cell.row - 1);
      if (missing > 0) heights[end - 1] += missing;
    }
    const natural = sum(heights) + layout.top + layout.bottom + layout.vGap * Math.max(0, rows - 1);
    if (height !== null) spread(heights, grabs, height - natural);
    if (height !== null && height < natural) shrinkGrabbing(heights, grabs, natural - height);
    return { heights, natural };
  }

  private arrangeLine(layout: GridLayout, children: Widget[], width: number, height: number | null, inside: number): Arrangement {
    const boxes = new Map<Widget, Box>();
    const fill = layout.kind !== "row";
    let x = layout.left;
    let y = layout.top;
    let line = 0;
    for (const child of children) {
      const share = layout.vertical || layout.kind === "stack" ? inside : inside / children.length;
      const size = this.measure(child, fill ? share : inside);
      const w = fill ? share : size.w;
      if (!layout.vertical && x > layout.left && x + w > width - layout.right + 0.5) {
        x = layout.left;
        y += line + layout.vGap;
        line = 0;
      }
      const full = fill && height !== null && !layout.vertical ? height - layout.top - layout.bottom : size.h;
      boxes.set(child, { x, y, w, h: Math.max(size.h, full) });
      line = Math.max(line, size.h);
      if (layout.vertical) y += size.h + layout.vGap;
      else x += w + layout.hGap;
    }
    return { size: { w: width, h: (layout.vertical ? Math.max(layout.top, y - layout.vGap) : y + line) + layout.bottom }, boxes };
  }
}

function measureLabel(widget: Widget, width: number): Size {
  if (has(widget, SWT.SEPARATOR) && !widget.text) return { w: 20, h: 1 };
  if (widget.picture && !widget.text) return { w: 24, h: 24 };
  const w = Math.min(width, textWidth(widget));
  return { w, h: textHeight(widget, w) };
}

function measureButton(widget: Widget, width: number): Size {
  if (isToggle(widget)) {
    const w = Math.min(width, textWidth(widget) + TOGGLE);
    return { w, h: Math.max(32, textHeight(widget, w - TOGGLE)) };
  }
  if (widget.picture && !widget.text) return { w: 48, h: BUTTON_HEIGHT };
  const w = Math.min(width, textWidth(widget) + 32);
  return { w, h: Math.max(BUTTON_HEIGHT, textHeight(widget, w - 24) + 2 * BUTTON_INSET + 12) };
}

/** The size a widget asks for while the code still builds it. */
export const naturalSize = (widget: Widget, width: number): Size => new WidgetLayout().measure(widget, width);
