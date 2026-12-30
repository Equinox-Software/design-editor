// The lines between nodes as SVG paths.

export const round = (value: number): number => Math.round(value * 10) / 10;

/** A path with right angles and rounded corners. */
export function roundedPath(points: ReadonlyArray<readonly [number, number]>, radius = 8): string {
  const parts = [`M ${round(points[0][0])} ${round(points[0][1])}`];
  for (let index = 1; index < points.length - 1; index += 1) {
    const [x, y] = points[index];
    const toward = ([ax, ay]: readonly [number, number]): string => {
      const length = Math.hypot(ax - x, ay - y) || 1;
      const step = Math.min(radius, length / 2) / length;
      return `${round(x + (ax - x) * step)} ${round(y + (ay - y) * step)}`;
    };
    parts.push(`L ${toward(points[index - 1])} Q ${round(x)} ${round(y)}, ${toward(points[index + 1])}`);
  }
  const [x, y] = points.at(-1)!;
  return `${parts.join(" ")} L ${round(x)} ${round(y)}`;
}

/** Leaves out points on a straight line between their neighbors. */
export const withoutBends = (points: ReadonlyArray<readonly [number, number]>): Array<readonly [number, number]> =>
  points.filter(([x, y], index) => {
    const [before, after] = [points[index - 1], points[index + 1]];
    if (!before || !after) return true;
    return !((Math.abs(before[0] - x) < 0.5 && Math.abs(after[0] - x) < 0.5) || (Math.abs(before[1] - y) < 0.5 && Math.abs(after[1] - y) < 0.5));
  });
