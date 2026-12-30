// Moves, turns and scales points the way the `transform` of SVG does.

import type { Point } from "./path-contours.ts";

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;

/** The numbers of `matrix(a b c d e f)`. */
export type Affine = readonly [number, number, number, number, number, number];

export const multiply = ([a, b, c, d, e, f]: Affine, [g, h, i, j, k, l]: Affine): Affine => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
];

export const transformPoint = ([a, b, c, d, e, f]: Affine, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

function stepOf(name: string, values: number[]): Affine | null {
  const [first, second, third] = values;
  switch (`${name} ${values.length}`) {
    case "matrix 6":
      return [first, second, third, values[3], values[4], values[5]];
    case "translate 1":
    case "translate 2":
      return [1, 0, 0, 1, first, second ?? 0];
    case "scale 1":
    case "scale 2":
      return [first, 0, 0, second ?? first, 0, 0];
    case "rotate 1":
    case "rotate 3": {
      const cos = Math.cos(radians(first));
      const sin = Math.sin(radians(first));
      const x = second ?? 0;
      const y = third ?? 0;
      return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y];
    }
    case "skewX 1":
      return [1, 0, Math.tan(radians(first)), 1, 0, 0];
    case "skewY 1":
      return [1, Math.tan(radians(first)), 0, 1, 0, 0];
    default:
      return null;
  }
}

/** Reads a `transform` attribute, or returns null when it has something else in it. */
export function parseTransform(text: string): Affine | null {
  let result: Affine = [1, 0, 0, 1, 0, 0];
  const pattern = /(\w+)\s*\(([^)]*)\)/g;
  if (text.replace(pattern, "").replace(/[\s,]/g, "")) return null;
  for (const [, name, list] of text.matchAll(pattern)) {
    const isReadable = !/[^\s,]/.test(list.replace(NUMBER, ""));
    const step = isReadable ? stepOf(name, (list.match(NUMBER) ?? []).map(Number)) : null;
    if (!step) return null;
    result = multiply(result, step);
  }
  return result;
}
