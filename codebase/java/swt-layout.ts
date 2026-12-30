// Turns the widgets of a page into a design: SWT's grid layout decides the
// sizes, and every widget becomes the layers a phone would show for it.

import { createNode, type DesignNode } from "../../src/core/design/model.ts";
import { estimateTextWidth as textWidth, wrapText } from "../../src/exchange/image/export-image.ts";
import { humanize } from "../../src/core/jsonforms/schema.ts";
import { muiIcon } from "../../src/core/icons/mui-icons.ts";
import {
  BUTTON_HEIGHT,
  FIELD_HEIGHT,
  PHONE,
  SWT,
  type GridData,
  type GridLayout,
  type PageResult,
  type Picture,
  type ScreenSize,
  type Widget,
} from "./widgets.ts";

const TITLE_BAR = 64;
const BUTTON_INSET = 6;
const FIELD_PAD = 16;
/** Width of a checkbox or radio button with the gap before its text. */
const TOGGLE = 32;
const SCROLLBAR = 10;
const LINE = 1.3;
/** Tabris draws 14 points as 16 density-independent pixels. */
const POINT = 8 / 7;

const COLORS = {
  accent: "#039BE5",
  ink: "#000000",
  barInk: "#1C1C1C",
  muted: "#757575",
  line: "#C6C6C6",
  outline: "#8C8C8C",
  image: "#E4E8EC",
  page: "#FFFFFF",
  shade: "#8C8C8C",
};

interface Size {
  w: number;
  h: number;
}
interface Box extends Size {
  x: number;
  y: number;
}

const DEFAULT_DATA: GridData = {
  t: "gridData",
  hAlign: SWT.BEGINNING,
  vAlign: SWT.CENTER,
  hGrab: false,
  vGrab: false,
  hSpan: 1,
  vSpan: 1,
  width: -1,
  height: -1,
  indent: 0,
  vIndent: 0,
  exclude: false,
};
const PLAIN: GridLayout = {
  t: "layout",
  kind: "grid",
  columns: 1,
  equal: false,
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  hGap: 5,
  vGap: 5,
  vertical: false,
  topControl: null,
};

const dataOf = (widget: Widget): GridData => widget.gridData ?? DEFAULT_DATA;
const has = (widget: Widget, style: number): boolean => (widget.style & style) !== 0;
const isToggle = (widget: Widget): boolean => widget.kind === "button" && (has(widget, SWT.CHECK) || has(widget, SWT.RADIO));

/** Without a layout SWT gives children no size at all; a plain column shows what is there. */
function layoutFor(widget: Widget): GridLayout {
  const layout = widget.layout ?? PLAIN;
  return widget.hasScrollbar ? { ...layout, right: layout.right + SCROLLBAR } : layout;
}

function shownChildren(widget: Widget): Widget[] {
  const { layout } = widget;
  if (layout?.kind === "stack") {
    const top = layout.topControl as { widget?: Widget } | null;
    return widget.children.filter((child, index) => (top?.widget ? child === top.widget : index === 0));
  }
  return widget.children.filter((child) => !dataOf(child).exclude);
}

// ------------------------------------------------------------ measuring

const textOf = (widget: Widget): string =>
  widget.text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
const weightOf = (widget: Widget): number => (widget.bold ? 700 : 400);
const sizeOf = (widget: Widget): number => Math.round(widget.fontSize * POINT);
const lineOf = (widget: Widget): number => Math.ceil(sizeOf(widget) * LINE);
const widthOfText = (widget: Widget): number =>
  Math.ceil(
    Math.max(
      0,
      ...textOf(widget)
        .split("\n")
        .map((line) => textWidth(line, sizeOf(widget), weightOf(widget))),
    ),
  ) + 2;

function textHeight(widget: Widget, width: number): number {
  const text = textOf(widget);
  if (!text) return lineOf(widget);
  return wrapText(text, Math.max(10, width), sizeOf(widget), weightOf(widget)).length * lineOf(widget);
}

/** Nested grids ask for the same size over and over, which would multiply with every level. */
let measured = new WeakMap<Widget, Map<number, Size>>();

/** The size a widget asks for when it may be at most `width` wide. */
function measure(widget: Widget, width: number): Size {
  const data = dataOf(widget);
  const limit = Math.round(data.width > 0 ? data.width : width);
  let sizes = measured.get(widget);
  if (!sizes) measured.set(widget, (sizes = new Map()));
  let size = sizes.get(limit);
  if (!size) {
    const natural = measureContent(widget, limit);
    size = { w: data.width > 0 ? data.width : natural.w, h: data.height > 0 ? data.height : natural.h };
    sizes.set(limit, size);
  }
  return size;
}

function measureContent(widget: Widget, width: number): Size {
  switch (widget.kind) {
    case "label": {
      if (has(widget, SWT.SEPARATOR) && !widget.text) return { w: 20, h: 1 };
      if (widget.picture && !widget.text) return { w: 24, h: 24 };
      const w = Math.min(width, widthOfText(widget));
      return { w, h: textHeight(widget, w) };
    }
    case "button": {
      if (isToggle(widget)) {
        const w = Math.min(width, widthOfText(widget) + TOGGLE);
        return { w, h: Math.max(32, textHeight(widget, w - TOGGLE)) };
      }
      if (widget.picture && !widget.text) return { w: 48, h: BUTTON_HEIGHT };
      const w = Math.min(width, widthOfText(widget) + 32);
      return { w, h: Math.max(BUTTON_HEIGHT, textHeight(widget, w - 24) + 2 * BUTTON_INSET + 12) };
    }
    case "text":
      return { w: Math.min(width, 120), h: has(widget, SWT.MULTI) && !has(widget, SWT.SINGLE) ? 96 : FIELD_HEIGHT };
    case "combo":
    case "date":
      return { w: Math.min(width, Math.max(104, widthOfText(widget) + 60)), h: FIELD_HEIGHT };
    case "image":
      return { w: Math.min(width, widget.picture?.size?.w ?? 48), h: widget.picture?.size?.h ?? 48 };
    case "list":
      return { w: Math.min(width, 200), h: 168 };
    case "progress":
      return { w: Math.min(width, 120), h: 6 };
    default: {
      if (widget.children.length === 0) return { w: 0, h: widget.kind === "canvas" ? 2 : 0 };
      const grid = arrange(widget, width, null);
      return { w: Math.min(width, grid.size.w), h: grid.size.h };
    }
  }
}

// ------------------------------------------------------------ the grid

interface Cell {
  widget: Widget;
  data: GridData;
  column: number;
  row: number;
  span: number;
}

function cellsOf(children: Widget[], layout: GridLayout): { cells: Cell[]; rows: number } {
  const taken = new Set<string>();
  const cells: Cell[] = [];
  let row = 0;
  let column = 0;
  let rows = 0;
  for (const widget of children) {
    const data = dataOf(widget);
    const span = Math.max(1, Math.min(layout.columns, data.hSpan));
    const free = (): boolean =>
      column + span <= layout.columns && Array.from({ length: span }, (_, index) => `${row}:${column + index}`).every((key) => !taken.has(key));
    while (!free()) {
      column += 1;
      if (column + span > layout.columns) {
        column = 0;
        row += 1;
      }
    }
    for (let down = 0; down < Math.max(1, data.vSpan); down += 1)
      for (let across = 0; across < span; across += 1) taken.add(`${row + down}:${column + across}`);
    cells.push({ widget, data, column, row, span });
    rows = Math.max(rows, row + Math.max(1, data.vSpan));
    column += span;
  }
  return { cells, rows };
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

function spread(sizes: number[], grabs: boolean[], extra: number): void {
  const targets = grabs.flatMap((grab, index) => (grab ? [index] : []));
  if (targets.length === 0 || extra <= 0) return;
  for (const index of targets) sizes[index] += extra / targets.length;
}

/** Rows that take spare height also give it back when there is too little. */
function shrinkGrabbing(sizes: number[], grabs: boolean[], missing: number): void {
  const room = sum(sizes.filter((_size, index) => grabs[index]));
  if (room === 0) return;
  const factor = Math.max(0, 1 - missing / room);
  sizes.forEach((size, index) => {
    if (grabs[index]) sizes[index] = size * factor;
  });
}

function shrink(sizes: number[], grabs: boolean[], available: number): void {
  const over = sum(sizes) - available;
  if (over <= 0) return;
  const targets = grabs.some(Boolean) ? grabs.flatMap((grab, index) => (grab ? [index] : [])) : sizes.map((_, index) => index);
  const room = sum(targets.map((index) => sizes[index]));
  for (const index of targets) sizes[index] = Math.max(16, sizes[index] - (over * sizes[index]) / Math.max(1, room));
}

/** Positions of the children for a given width, and for a given height when there is one. */
function arrange(parent: Widget, width: number, height: number | null): { size: Size; boxes: Map<Widget, Box> } {
  const layout = layoutFor(parent);
  const children = shownChildren(parent);
  const boxes = new Map<Widget, Box>();
  const insideW = Math.max(16, width - layout.left - layout.right);
  if (layout.kind === "row" || layout.kind === "fill" || layout.kind === "stack") return arrangeLine(layout, children, width, height, insideW);

  const { cells, rows } = cellsOf(children, layout);
  const columns = layout.columns;
  const available = Math.max(16, insideW - layout.hGap * (columns - 1));
  const widths = Array.from({ length: columns }, () => 0);
  const grabs = Array.from({ length: columns }, () => false);
  for (const cell of cells.filter((entry) => entry.span === 1)) {
    widths[cell.column] = Math.max(widths[cell.column], measure(cell.widget, available).w + cell.data.indent);
    if (cell.data.hGrab) grabs[cell.column] = true;
  }
  for (const cell of cells.filter((entry) => entry.span > 1)) {
    const covered = Array.from({ length: cell.span }, (_, index) => cell.column + index);
    if (cell.data.hGrab && !covered.some((index) => grabs[index])) grabs[cell.column + cell.span - 1] = true;
    const missing = measure(cell.widget, insideW).w - sum(covered.map((index) => widths[index])) - layout.hGap * (cell.span - 1);
    if (missing > 0) widths[cell.column + cell.span - 1] += missing;
  }
  if (layout.equal) widths.fill(grabs.some(Boolean) ? available / columns : Math.min(available / columns, Math.max(...widths)));
  shrink(widths, grabs, available);
  const natural = sum(widths) + layout.hGap * (columns - 1) + layout.left + layout.right;
  spread(widths, grabs, available - sum(widths));

  const spanWidth = (cell: Cell): number => sum(widths.slice(cell.column, cell.column + cell.span)) + layout.hGap * (cell.span - 1);
  const childWidth = (cell: Cell): number => {
    const room = spanWidth(cell) - cell.data.indent;
    return cell.data.hAlign === SWT.FILL ? room : Math.min(room, measure(cell.widget, room).w);
  };
  const heights = Array.from({ length: rows }, () => 0);
  const rowGrabs = Array.from({ length: rows }, () => false);
  for (const cell of cells) {
    const need = measure(cell.widget, childWidth(cell)).h + cell.data.vIndent;
    if (cell.data.vSpan <= 1) heights[cell.row] = Math.max(heights[cell.row], need);
    if (cell.data.vGrab) rowGrabs[Math.min(rows - 1, cell.row + cell.data.vSpan - 1)] = true;
  }
  for (const cell of cells.filter((entry) => entry.data.vSpan > 1)) {
    const end = Math.min(rows, cell.row + cell.data.vSpan);
    const missing = measure(cell.widget, childWidth(cell)).h - sum(heights.slice(cell.row, end)) - layout.vGap * (end - cell.row - 1);
    if (missing > 0) heights[end - 1] += missing;
  }
  const frame = layout.top + layout.bottom + layout.vGap * Math.max(0, rows - 1);
  const naturalH = sum(heights) + frame;
  if (height !== null) spread(heights, rowGrabs, height - naturalH);
  if (height !== null && height < naturalH) shrinkGrabbing(heights, rowGrabs, naturalH - height);

  const startOf = (sizes: number[], index: number, gap: number): number => sum(sizes.slice(0, index)) + gap * index;
  for (const cell of cells) {
    const roomW = spanWidth(cell) - cell.data.indent;
    const w = childWidth(cell);
    const end = Math.min(rows, cell.row + Math.max(1, cell.data.vSpan));
    const roomH = sum(heights.slice(cell.row, end)) + layout.vGap * (end - cell.row - 1) - cell.data.vIndent;
    const wanted = measure(cell.widget, w).h;
    const h = cell.data.vAlign === SWT.FILL ? roomH : Math.min(roomH, wanted);
    boxes.set(cell.widget, {
      x: layout.left + startOf(widths, cell.column, layout.hGap) + cell.data.indent + offset(cell.data.hAlign, roomW - w),
      y: layout.top + startOf(heights, cell.row, layout.vGap) + cell.data.vIndent + offset(cell.data.vAlign, roomH - h),
      w,
      h,
    });
  }
  return { size: { w: natural, h: naturalH }, boxes };
}

function offset(align: number, free: number): number {
  if (align === SWT.CENTER) return free / 2;
  return align === SWT.END || align === SWT.RIGHT || align === SWT.BOTTOM || align === 3 ? free : 0;
}

function arrangeLine(layout: GridLayout, children: Widget[], width: number, height: number | null, inside: number): { size: Size; boxes: Map<Widget, Box> } {
  const boxes = new Map<Widget, Box>();
  const fill = layout.kind !== "row";
  let x = layout.left;
  let y = layout.top;
  let line = 0;
  for (const child of children) {
    const share = layout.vertical || layout.kind === "stack" ? inside : inside / children.length;
    const size = measure(child, fill ? share : inside);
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

// ------------------------------------------------------------ drawing

/** A picture of the codebase, stored in the design under its name. */
export interface StoredPicture {
  name: string;
}

/** What a page needs to know about the app around it. */
export interface AppLook {
  /** Screen of a page class. */
  pages: Map<string, string>;
  /** Colors of the native theme. */
  bar: string;
  button: string;
  /** The app adds entries to the menu of every page. */
  hasMenu: boolean;
  screen: ScreenSize;
  picture(picture: Picture): StoredPicture | null;
}

export const DEFAULT_LOOK = { bar: "#C6C6C6", button: "#646464", hasMenu: false, screen: PHONE };

const round = (value: number): number => Math.round(value);

function text(value: string, box: Box, style: Partial<DesignNode>): DesignNode {
  return createNode("text", {
    name: value || "Text",
    text: value,
    x: round(box.x),
    y: round(box.y),
    w: round(box.w),
    h: round(box.h),
    fill: "none",
    radius: 0,
    ...style,
  });
}

function icon(name: string, box: Box, textColor: string): DesignNode {
  return createNode("icon", { name: humanize(name), x: round(box.x), y: round(box.y), w: box.w, h: box.h, icon: muiIcon(name), textColor });
}

function nameOf(widget: Widget): string {
  if (widget.name) return humanize(widget.name);
  const own = textOf(widget).split("\n")[0].trim();
  return own || humanize(widget.type.replace(/^App(?=[A-Z])/, ""));
}

function alignOf(widget: Widget): DesignNode["align"] {
  if (has(widget, SWT.CENTER)) return "center";
  return has(widget, SWT.RIGHT) ? "right" : "left";
}

function draw(widget: Widget, box: Box, look: AppLook): DesignNode | null {
  if (box.w < 0.5 || box.h < 0.5) return null;
  const at = { x: round(box.x), y: round(box.y), w: Math.max(1, round(box.w)), h: Math.max(1, round(box.h)) };
  const node = drawKind(widget, at, look);
  if (!node) return null;
  if (!widget.visible) node.visible = false;
  if (!widget.enabled) node.opacity = 0.5;
  const screen = widget.links.map((link) => look.pages.get(link)).find((entry) => entry !== undefined);
  if (screen) node.link = { screen };
  return node;
}

function drawKind(widget: Widget, at: Box, look: AppLook): DesignNode | null {
  const name = nameOf(widget);
  const fill = widget.background ?? "none";
  const color = widget.foreground ?? COLORS.ink;
  const value = textOf(widget);
  const font = { fontSize: sizeOf(widget), fontWeight: weightOf(widget) };

  switch (widget.kind) {
    case "label": {
      if (has(widget, SWT.SEPARATOR) && !value) return createNode("rect", { name: "Separator", ...at, fill: COLORS.line, radius: 0, component: "divider" });
      if (!value)
        return widget.picture ? picture(name, at, widget.picture, look) : fill === "none" ? null : createNode("rect", { name, ...at, fill, radius: 0 });
      const h = Math.min(at.h, textHeight(widget, at.w));
      const label = text(value, { ...at, y: at.y + (at.h - h) / 2, h }, { name: value, textColor: color, align: alignOf(widget), ...font });
      if (fill === "none") return label;
      return createNode("frame", { name, ...at, fill, radius: 0, children: [{ ...label, x: 0, y: label.y - at.y }] });
    }
    case "button":
      return isToggle(widget) ? drawToggle(widget, name, at) : drawButton(widget, name, at, look);
    case "text":
    case "combo":
    case "date":
      return drawField(widget, name, at);
    case "image":
      return picture(name, at, widget.picture, look);
    case "progress":
      return createNode("rect", { name, ...at, h: Math.min(at.h, 6), fill: look.button, radius: 3, component: "progress" });
    case "list":
      return drawList(name, at);
    default:
      return drawComposite(widget, name, at, look);
  }
}

function drawToggle(widget: Widget, name: string, at: Box): DesignNode {
  const isRadio = has(widget, SWT.RADIO);
  const h = textHeight(widget, at.w - TOGGLE);
  const mark = {
    x: 0,
    y: round((at.h - 20) / 2),
    w: 20,
    h: 20,
    fill: widget.selected ? COLORS.accent : "#FFFFFF",
    border: { color: widget.selected ? COLORS.accent : COLORS.outline, width: 2 },
  };
  return createNode("frame", {
    name,
    ...at,
    fill: widget.background ?? "none",
    radius: 0,
    component: isRadio ? "radio" : "checkbox",
    children: [
      createNode(isRadio ? "ellipse" : "rect", { name: isRadio ? "Radio" : "Box", radius: isRadio ? 0 : 3, ...mark }),
      text(
        textOf(widget),
        { x: TOGGLE, y: (at.h - h) / 2, w: at.w - TOGGLE, h },
        { textColor: widget.foreground ?? COLORS.ink, fontSize: sizeOf(widget), fontWeight: weightOf(widget) },
      ),
    ],
  });
}

/** Android keeps some of a button's height as distance to its neighbours. */
function drawButton(widget: Widget, name: string, at: Box, look: AppLook): DesignNode {
  const value = textOf(widget);
  const face = { x: at.x, y: at.y + BUTTON_INSET, w: at.w, h: Math.max(12, at.h - 2 * BUTTON_INSET) };
  const h = Math.min(face.h, textHeight(widget, face.w - 24));
  const label = value
    ? text(
        value,
        { x: 12, y: (face.h - h) / 2, w: face.w - 24, h },
        { textColor: widget.foreground ?? "#FFFFFF", align: "center", fontSize: sizeOf(widget), fontWeight: weightOf(widget) },
      )
    : picture("Icon", { x: round((face.w - 24) / 2), y: round((face.h - 24) / 2), w: 24, h: 24 }, widget.picture, look);
  return createNode("frame", { name: value || name, ...face, fill: widget.background ?? look.button, radius: 4, component: "button", children: [label] });
}

function drawField(widget: Widget, name: string, at: Box): DesignNode {
  const value = textOf(widget);
  const shown = value || widget.message;
  const h = lineOf(widget);
  const y = has(widget, SWT.MULTI) && !has(widget, SWT.SINGLE) ? 12 : (at.h - h) / 2;
  const pad = Math.min(FIELD_PAD, round(at.w / 6));
  const glyph = widget.kind === "text" ? null : widget.kind === "combo" ? "ArrowDropDown" : "CalendarToday";
  const children: DesignNode[] = [];
  if (shown) {
    const w = Math.max(10, at.w - pad - (glyph ? 36 : pad));
    children.push(
      text(
        shown,
        { x: pad, y, w, h },
        { textColor: value ? (widget.foreground ?? COLORS.ink) : COLORS.muted, align: alignOf(widget), fontSize: sizeOf(widget), fontWeight: weightOf(widget) },
      ),
    );
  }
  if (glyph) {
    const size = glyph === "ArrowDropDown" ? 24 : 20;
    children.push(icon(glyph, { x: at.w - size - 8, y: (at.h - size) / 2, w: size, h: size }, COLORS.muted));
  }
  return createNode("frame", {
    name: widget.message || name,
    ...at,
    fill: widget.background ?? "#FFFFFF",
    radius: 4,
    border: { color: COLORS.outline, width: 1 },
    component: "input",
    children,
  });
}

/** The real picture where the code names one, else a gray box in its place. */
function picture(name: string, box: Box, source: Picture | null, look: AppLook): DesignNode {
  const stored = source && look.picture(source);
  if (stored) return createNode("rect", { name, x: box.x, y: box.y, w: box.w, h: box.h, fill: "none", radius: 0, image: stored.name });
  const size = Math.min(48, box.w * 0.4, box.h * 0.4);
  const children = size < 16 ? [] : [icon("Image", { x: (box.w - size) / 2, y: (box.h - size) / 2, w: round(size), h: round(size) }, "#A9B3BD")];
  return createNode(children.length > 0 ? "frame" : "rect", {
    name,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    fill: COLORS.image,
    radius: Math.min(4, box.h / 4),
    children,
  });
}

/** The rows of a viewer come from its label provider at run time. */
function drawList(name: string, at: Box): DesignNode {
  const row = 56;
  const count = Math.max(1, Math.min(4, Math.floor(at.h / row)));
  const children = Array.from({ length: count }, (_, index) =>
    createNode("frame", {
      name: "Row",
      x: 0,
      y: index * row,
      w: at.w,
      h: row,
      fill: "none",
      radius: 0,
      children: [
        createNode("rect", { name: "Title", x: 12, y: 14, w: round(at.w * 0.5), h: 10, fill: COLORS.image, radius: 3 }),
        createNode("rect", { name: "Detail", x: 12, y: 32, w: round(at.w * 0.32), h: 8, fill: "#ECEFF2", radius: 3 }),
        createNode("rect", { name: "Separator", x: 0, y: row - 1, w: at.w, h: 1, fill: COLORS.line, radius: 0, component: "divider" }),
      ],
    }),
  );
  return createNode("frame", { name, ...at, fill: "#FFFFFF", radius: 0, children });
}

function drawComposite(widget: Widget, name: string, at: Box, look: AppLook): DesignNode | null {
  const fill = widget.background ?? "none";
  const { radius } = widget;
  const { boxes } = arrange(widget, at.w, at.h);
  const children = [...boxes].flatMap(([child, box]) => draw(child, box, look) ?? []);
  if (children.length === 0) return fill === "none" ? null : createNode("rect", { name, ...at, fill, radius });
  // A wrapper that draws nothing and holds one layer only adds a level to the tree.
  if (children.length === 1 && widget.visible && widget.enabled) {
    const [only] = children;
    const coversAll = only.x <= 0 && only.y <= 0 && only.x + only.w >= at.w && only.y + only.h >= at.h && only.opacity === 1 && only.visible;
    const outline = fill !== "none" && isInset(only, at) ? { border: { color: fill, width: only.x }, x: at.x, y: at.y, w: at.w, h: at.h, radius } : null;
    if (outline && only.type === "frame") {
      const inset = only.x;
      return {
        ...only,
        ...outline,
        name,
        ...(widget.links.length > 0 ? linkOf(widget, look) : {}),
        children: only.children.map((child) => ({ ...child, x: child.x + inset, y: child.y + inset })),
      };
    }
    if ((fill === "none" || (coversAll && only.fill !== "none" && only.radius === 0 && radius === 0)) && widget.links.length === 0)
      return { ...only, x: only.x + at.x, y: only.y + at.y };
  }
  return createNode("frame", { name, ...at, fill, radius, children });
}

const linkOf = (widget: Widget, look: AppLook): Partial<DesignNode> => {
  const screen = widget.links.map((link) => look.pages.get(link)).find((entry) => entry !== undefined);
  return screen ? { link: { screen } } : {};
};

/** Filled boxes that leave a thin even edge of their parent are how the code draws outlines. */
const isInset = (inner: DesignNode, outer: Box): boolean =>
  inner.x > 0 &&
  inner.x <= 3 &&
  inner.y === inner.x &&
  inner.w === outer.w - 2 * inner.x &&
  inner.h === outer.h - 2 * inner.y &&
  inner.fill !== "none" &&
  inner.border === null;

function drawTitleBar(result: PageResult, title: string, look: AppLook): DesignNode {
  const { w } = look.screen;
  const children: DesignNode[] = [];
  if (result.canGoBack) children.push(icon("ArrowBack", { x: 24, y: (TITLE_BAR - 24) / 2, w: 24, h: 24 }, COLORS.barInk));
  const shown = result.actions.filter((action) => action.visible);
  const hasMenu = shown.some((action) => action.isInMenu) || (look.hasMenu && result.canGoBack);
  let right = w - 8;
  if (hasMenu) {
    right -= 40;
    children.push(icon("MoreVert", { x: right + 10, y: (TITLE_BAR - 24) / 2, w: 24, h: 24 }, COLORS.barInk));
  }
  for (const action of shown.filter((entry) => !entry.isInMenu).slice(0, 3)) {
    right -= 48;
    const box = { x: right + 6, y: (TITLE_BAR - 36) / 2, w: 36, h: 36 };
    children.push({ ...picture(humanize(action.title || action.id.split(".").pop()!), box, action.picture, look), opacity: action.enabled ? 1 : 0.6 });
  }
  const x = result.canGoBack ? 80 : 16;
  children.push(text(title, { x, y: 19, w: Math.max(40, right - x - 8), h: 26 }, { textColor: COLORS.barInk, fontSize: 20, fontWeight: 500 }));
  return createNode("frame", { name: "Title bar", x: 0, y: 0, w, h: TITLE_BAR, fill: look.bar, radius: 0, resize: { x: "stretch", y: "top" }, children });
}

/** One phone screen: the title bar and the page below it, as tall as its content needs. */
export function drawPage(result: PageResult, name: string, look: AppLook): DesignNode {
  measured = new WeakMap();
  const { screen } = look;
  const top = result.isPopup ? 0 : TITLE_BAR;
  const natural = arrange(result.root, screen.w, null).size.h;
  const body = Math.max(screen.h - top, Math.ceil(natural));
  const { boxes } = arrange(result.root, screen.w, body);
  const content = [...boxes].flatMap(([child, box]) => draw(child, { ...box, y: box.y + top }, look) ?? []);
  const title = result.title || humanize(name.replace(/Page(Impl)?$/, ""));
  const background = result.isPopup ? COLORS.shade : (result.root.background ?? COLORS.page);
  return createNode("frame", {
    name,
    w: screen.w,
    h: top + body,
    fill: background,
    radius: 0,
    children: result.isPopup ? content : [drawTitleBar(result, title, look), ...content],
  });
}

/** The size a widget asks for while the code still builds it. */
export function naturalSize(widget: Widget, width: number): Size {
  measured = new WeakMap();
  return measure(widget, width);
}
