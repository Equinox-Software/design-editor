// The box around an SVG path, by its points and handles.

import { type Bounds, boundsOf } from "../../core/geometry/box.ts";

/** How many numbers each command takes. */
const ARGUMENTS: Record<string, number> = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 };

type Point = [x: number, y: number];

/** The points of a command and its handles, from where the pen is; its last one is where the pen goes. */
function pointsOf(command: string, values: number[], [x, y]: Point): Point[] {
  const isRelative = command === command.toLowerCase();
  const place = (px: number, py: number): Point => (isRelative ? [x + px, y + py] : [px, py]);
  switch (command.toUpperCase()) {
    case "H":
      return [[place(values[0], 0)[0], y]];
    case "V":
      return [[x, place(0, values[0])[1]]];
    case "A":
      return [place(values[5], values[6])];
    default:
      return values.flatMap((value, index) => (index % 2 === 0 ? [place(value, values[index + 1])] : []));
  }
}

export function pathBounds(d: string): Bounds | null {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
  if (!tokens) return null;
  const points: Point[] = [];
  let index = 0;
  let command = "";
  let pen: Point = [0, 0];
  let start: Point = [0, 0];
  while (index < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[index])) command = tokens[index++];
    if (!command) return null;
    if (command.toUpperCase() === "Z") {
      pen = start;
      points.push(pen);
      command = "";
      continue;
    }
    const count = ARGUMENTS[command.toUpperCase()];
    if (!count) return null;
    if (index >= tokens.length && "MLT".includes(command.toUpperCase())) break;
    const values = Array.from({ length: count }, () => Number.parseFloat(tokens[index++] ?? "0"));
    const reached = pointsOf(command, values, pen);
    points.push(...reached);
    pen = reached.at(-1)!;
    if (command.toUpperCase() === "M") {
      start = pen;
      // More points after a move are lines.
      command = command === "m" ? "l" : "L";
    }
  }
  const bounds = boundsOf(points.map(([x, y]) => ({ x, y, w: 0, h: 0 })));
  return bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y) ? bounds : null;
}
