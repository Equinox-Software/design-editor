// Turns lines with a width into shapes to fill.

import { linesForTurn, type Contour, type Point } from "./path-contours.ts";

export interface StrokeStyle {
  width: number;
  /** As in SVG: butt, round or square. */
  cap: string;
  /** As in SVG: miter, round or bevel. */
  join: string;
  miterLimit: number;
}

/** Turns below this angle come from curves, where every kind of join looks the same. */
const SMOOTH_COSINE = 0.99;

function circle([x, y]: Point, radius: number, tolerance: number): Point[] {
  const count = Math.max(8, linesForTurn(2 * Math.PI, radius, tolerance));
  return Array.from({ length: count }, (_, index) => {
    const angle = (2 * Math.PI * index) / count;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
}

const directionOf = ([ax, ay]: Point, [bx, by]: Point): Point => {
  const length = Math.hypot(bx - ax, by - ay);
  return [(bx - ax) / length, (by - ay) / length];
};

/** A rectangle around the line from a to b, longer by `before` and `after`. */
function bar(a: Point, b: Point, [dx, dy]: Point, half: number, before: number, after: number): Point[] {
  const from: Point = [a[0] - dx * before, a[1] - dy * before];
  const to: Point = [b[0] + dx * after, b[1] + dy * after];
  return [
    [from[0] + dy * half, from[1] - dx * half],
    [to[0] + dy * half, to[1] - dx * half],
    [to[0] - dy * half, to[1] + dx * half],
    [from[0] - dy * half, from[1] + dx * half],
  ];
}

function joint(at: Point, before: Point, after: Point, half: number, style: StrokeStyle, tolerance: number): Point[] {
  const cosine = before[0] * after[0] + before[1] * after[1];
  if (style.join === "round" && cosine < SMOOTH_COSINE) return circle(at, half, tolerance);
  const outside = before[0] * after[1] - before[1] * after[0] > 0 ? half : -half;
  const edge = ([dx, dy]: Point): Point => [at[0] + dy * outside, at[1] - dx * outside];
  const corners = [at, edge(before)];
  if (style.join === "miter" && 2 <= style.miterLimit ** 2 * (1 + cosine)) {
    const reach = outside / (1 + cosine);
    corners.push([at[0] + (before[1] + after[1]) * reach, at[1] - (before[0] + after[0]) * reach]);
  }
  corners.push(edge(after));
  return outside > 0 ? corners : corners.reverse();
}

/** Shapes that together cover the stroke. They turn the same way, so filling them with the nonzero rule joins them. */
export function strokeOutline(contours: Contour[], style: StrokeStyle, tolerance: number): Point[][] {
  const half = style.width / 2;
  if (!(half > 0)) return [];
  const shapes: Point[][] = [];
  for (const { points, closed } of contours) {
    const stops = points.filter((point, index) => index === 0 || point[0] !== points[index - 1][0] || point[1] !== points[index - 1][1]);
    const start = stops[0];
    const last = stops.at(-1)!;
    if (closed && stops.length > 1 && (start[0] !== last[0] || start[1] !== last[1])) stops.push(start);
    const extra = style.cap === "square" ? half : 0;
    if (style.cap === "round" && (!closed || stops.length === 1)) shapes.push(circle(start, half, tolerance), circle(last, half, tolerance));
    if (stops.length === 1) {
      if (extra > 0) shapes.push(bar(start, start, [1, 0], half, extra, extra));
      continue;
    }
    const directions = stops.slice(1).map((stop, index) => directionOf(stops[index], stop));
    directions.forEach((direction, index) => {
      const isFirst = index === 0;
      const isLast = index === directions.length - 1;
      shapes.push(bar(stops[index], stops[index + 1], direction, half, !closed && isFirst ? extra : 0, !closed && isLast ? extra : 0));
      if (!isFirst || closed) shapes.push(joint(stops[index], directions.at(index - 1)!, direction, half, style, tolerance));
    });
  }
  return shapes;
}
