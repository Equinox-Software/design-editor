// The arithmetic of SWT's grid: which cell a child takes, and how columns and
// rows share the room.

import type { GridData, GridLayout, Widget } from "../widgets.ts";

export interface Cell {
  widget: Widget;
  data: GridData;
  column: number;
  row: number;
  span: number;
}

export function cellsOf(children: Widget[], layout: GridLayout, dataOf: (widget: Widget) => GridData): { cells: Cell[]; rows: number } {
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

export const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/** Gives spare room to the tracks that take it. */
export function spread(sizes: number[], grabs: boolean[], extra: number): void {
  const targets = grabs.flatMap((grab, index) => (grab ? [index] : []));
  if (targets.length === 0 || extra <= 0) return;
  for (const index of targets) sizes[index] += extra / targets.length;
}

/** Rows that take spare height also give it back when there is too little. */
export function shrinkGrabbing(sizes: number[], grabs: boolean[], missing: number): void {
  const room = sum(sizes.filter((_size, index) => grabs[index]));
  if (room === 0) return;
  const factor = Math.max(0, 1 - missing / room);
  sizes.forEach((size, index) => {
    if (grabs[index]) sizes[index] = size * factor;
  });
}

export function shrink(sizes: number[], grabs: boolean[], available: number): void {
  const over = sum(sizes) - available;
  if (over <= 0) return;
  const targets = grabs.some(Boolean) ? grabs.flatMap((grab, index) => (grab ? [index] : [])) : sizes.map((_, index) => index);
  const room = sum(targets.map((index) => sizes[index]));
  for (const index of targets) sizes[index] = Math.max(16, sizes[index] - (over * sizes[index]) / Math.max(1, room));
}

/** Room of some neighbouring tracks with the gaps between them. */
export const trackRoom = (sizes: number[], from: number, to: number, gap: number): number => sum(sizes.slice(from, to)) + gap * (to - from - 1);

/** Where a track starts. */
export const trackStart = (sizes: number[], index: number, gap: number): number => sum(sizes.slice(0, index)) + gap * index;
