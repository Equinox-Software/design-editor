// Rectangles in the coordinates of the canvas.

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const right = (box: Bounds): number => box.x + box.w;
export const bottom = (box: Bounds): number => box.y + box.h;
export const overlapX = (a: Bounds, b: Bounds): number => Math.min(right(a), right(b)) - Math.max(a.x, b.x);
const overlapY = (a: Bounds, b: Bounds): number => Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
export const overlaps = (a: Bounds, b: Bounds): boolean => overlapX(a, b) > 0.5 && overlapY(a, b) > 0.5;
export const contains = (outer: Bounds, inner: Bounds): boolean =>
  inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && right(inner) <= right(outer) + 0.5 && bottom(inner) <= bottom(outer) + 0.5;

/** Whether two boxes share at least half the height of the lower one. */
export const areBeside = (a: Bounds, b: Bounds): boolean => overlapY(a, b) >= Math.min(a.h, b.h) / 2;

/** The smallest box around several others; null when there are none. */
export function boundsOf(boxes: readonly Bounds[]): Bounds | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.w);
    maxY = Math.max(maxY, box.y + box.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
