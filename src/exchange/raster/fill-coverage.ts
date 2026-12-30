// Measures how much of each pixel a shape covers.

import type { Point } from "./path-contours.ts";

export type FillRule = "nonzero" | "evenodd";

/** Lines measured in each row of pixels. Along a line the coverage is exact. */
const LINES = 16;

interface Crossing {
  x: number;
  direction: 1 | -1;
}

function findCrossings(shapes: Point[][], height: number): Crossing[][] {
  const lines = Array.from({ length: height * LINES }, (): Crossing[] => []);
  for (const shape of shapes) {
    shape.forEach(([bx, by], index) => {
      const [ax, ay] = shape.at(index - 1)!;
      const direction = ay < by ? 1 : -1;
      const first = Math.max(0, Math.ceil(Math.min(ay, by) * LINES - 0.5));
      const end = Math.min(lines.length, Math.ceil(Math.max(ay, by) * LINES - 0.5));
      for (let line = first; line < end; line += 1) {
        const y = (line + 0.5) / LINES;
        lines[line].push({ x: ax + ((y - ay) / (by - ay)) * (bx - ax), direction });
      }
    });
  }
  return lines;
}

/** From 0 to 1 for each pixel, row by row. Shapes that are not closed are closed with a line. */
export function fillCoverage(shapes: Point[][], rule: FillRule, width: number, height: number): Float32Array {
  const coverage = new Float32Array(width * height);
  findCrossings(shapes, height).forEach((crossings, line) => {
    crossings.sort((a, b) => a.x - b.x);
    const row = Math.floor(line / LINES) * width;
    let winding = 0;
    for (let index = 0; index + 1 < crossings.length; index += 1) {
      winding += crossings[index].direction;
      if (rule === "evenodd" ? winding % 2 === 0 : winding === 0) continue;
      const from = Math.max(0, crossings[index].x);
      const to = Math.min(width, crossings[index + 1].x);
      for (let column = Math.floor(from); column < to; column += 1) coverage[row + column] += (Math.min(to, column + 1) - Math.max(from, column)) / LINES;
    }
  });
  return coverage;
}
