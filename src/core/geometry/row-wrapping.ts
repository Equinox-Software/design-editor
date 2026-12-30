// How the children of a wrapping row are divided into lines.

import type { DesignNode } from "../design/model.ts";

/** The lines things of these widths take, as their indexes. */
export function breakLines(widths: readonly number[], innerWidth: number, gap: number): number[][] {
  const lines: number[][] = [];
  let used = 0;
  for (let index = 0; index < widths.length; index += 1) {
    const line = lines.at(-1);
    if (line && used + gap + widths[index] <= innerWidth + 0.5) {
      line.push(index);
      used += gap + widths[index];
    } else {
      lines.push([index]);
      used = widths[index];
    }
  }
  return lines;
}

/** The lines the children of a wrapping row take at the width they have. */
export const wrapLines = (children: DesignNode[], innerWidth: number, gap: number): DesignNode[][] =>
  breakLines(
    children.map((child) => child.w),
    innerWidth,
    gap,
  ).map((line) => line.map((index) => children[index]));
