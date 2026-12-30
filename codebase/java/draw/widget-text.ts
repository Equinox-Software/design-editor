// The text of a widget and the room it takes.

import { estimateTextWidth, wrapText } from "../../../src/exchange/image/export-image.ts";
import { SWT } from "../swt.ts";
import type { Widget } from "../widgets.ts";

const LINE = 1.3;
/** Tabris draws 14 points as 16 density-independent pixels. */
const POINT = 8 / 7;

export const has = (widget: Widget, style: number): boolean => (widget.style & style) !== 0;
export const isToggle = (widget: Widget): boolean => widget.kind === "button" && (has(widget, SWT.CHECK) || has(widget, SWT.RADIO));
/** A text field for more than one line. */
export const isMultiline = (widget: Widget): boolean => has(widget, SWT.MULTI) && !has(widget, SWT.SINGLE);

export const textOf = (widget: Widget): string =>
  widget.text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

const weightOf = (widget: Widget): number => (widget.bold ? 700 : 400);
const sizeOf = (widget: Widget): number => Math.round(widget.fontSize * POINT);
export const fontOf = (widget: Widget): { fontSize: number; fontWeight: number } => ({ fontSize: sizeOf(widget), fontWeight: weightOf(widget) });
export const lineOf = (widget: Widget): number => Math.ceil(sizeOf(widget) * LINE);

export function textWidth(widget: Widget): number {
  const lines = textOf(widget).split("\n");
  return Math.ceil(Math.max(0, ...lines.map((line) => estimateTextWidth(line, sizeOf(widget), weightOf(widget))))) + 2;
}

export function textHeight(widget: Widget, width: number): number {
  const text = textOf(widget);
  if (!text) return lineOf(widget);
  return wrapText(text, Math.max(10, width), sizeOf(widget), weightOf(widget)).length * lineOf(widget);
}
