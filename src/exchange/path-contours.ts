// Reads SVG path data and turns its curves into short straight lines.

export type Point = readonly [x: number, y: number];

export interface Contour {
  points: Point[];
  closed: boolean;
}

const NUMBER = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/iy;
/** The flags of an arc may stand together without a space, as in `a1 1 0 012 2`. */
const FLAG = /[\s,]*([01])/y;
const COMMAND = /[\s,]*([a-z])/iy;
const REST = /[\s,]*$/y;

const NUMBERS_OF: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const MAX_LINES = 256;

interface Command {
  /** Upper case; whether it was relative is in `isRelative`. */
  name: string;
  isRelative: boolean;
  values: number[];
}

/** The commands of a path with repeated ones written out, or null when it cannot be read. */
function readCommands(data: string): Command[] | null {
  const commands: Command[] = [];
  let position = 0;
  const take = (pattern: RegExp): string | null => {
    pattern.lastIndex = position;
    const match = pattern.exec(data);
    if (!match) return null;
    position = pattern.lastIndex;
    return match[1] ?? "";
  };
  while (take(REST) === null) {
    const letter = take(COMMAND);
    if (letter === null) return null;
    let name = letter.toUpperCase();
    const count = NUMBERS_OF[name];
    if (count === undefined || (commands.length === 0 && name !== "M")) return null;
    const isRelative = letter !== name;
    do {
      const values: number[] = [];
      while (values.length < count) {
        const isFlag = name === "A" && (values.length === 3 || values.length === 4);
        const value = take(isFlag ? FLAG : NUMBER);
        if (value === null) return null;
        values.push(Number(value));
      }
      commands.push({ name, isRelative, values });
      if (name === "M") name = "L";
      NUMBER.lastIndex = position;
    } while (count > 0 && NUMBER.test(data));
  }
  return commands;
}

function addCubic(points: Point[], from: Point, a: Point, b: Point, to: Point, tolerance: number): void {
  const bend = Math.max(Math.hypot(from[0] - 2 * a[0] + b[0], from[1] - 2 * a[1] + b[1]), Math.hypot(a[0] - 2 * b[0] + to[0], a[1] - 2 * b[1] + to[1]));
  const lines = Math.min(MAX_LINES, Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / tolerance))));
  for (let line = 1; line < lines; line += 1) {
    const t = line / lines;
    const s = 1 - t;
    const at = (axis: 0 | 1): number => s * s * s * from[axis] + 3 * s * s * t * a[axis] + 3 * s * t * t * b[axis] + t * t * t * to[axis];
    points.push([at(0), at(1)]);
  }
  points.push(to);
}

/** How many lines draw a turn of `angle` with this radius closely enough. */
export function linesForTurn(angle: number, radius: number, tolerance: number): number {
  const step = 2 * Math.acos(Math.max(0, 1 - tolerance / radius));
  return Math.min(MAX_LINES, Math.max(1, Math.ceil(Math.abs(angle) / step)));
}

/** Follows the conversion from endpoints to a center in the SVG specification, appendix B.2.4. */
function addArc(points: Point[], from: Point, values: number[], to: Point, tolerance: number): void {
  let rx = Math.abs(values[0]);
  let ry = Math.abs(values[1]);
  if (from[0] === to[0] && from[1] === to[1]) return;
  if (rx === 0 || ry === 0) {
    points.push(to);
    return;
  }
  const cos = Math.cos((values[2] * Math.PI) / 180);
  const sin = Math.sin((values[2] * Math.PI) / 180);
  const halfX = (from[0] - to[0]) / 2;
  const halfY = (from[1] - to[1]) / 2;
  const x = cos * halfX + sin * halfY;
  const y = cos * halfY - sin * halfX;
  const reach = Math.hypot(x / rx, y / ry);
  if (reach > 1) {
    rx *= reach;
    ry *= reach;
  }
  const isLarge = values[3] === 1;
  const isSweep = values[4] === 1;
  const spread = (x / rx) ** 2 + (y / ry) ** 2;
  const offset = Math.sqrt(Math.max(0, 1 / spread - 1)) * (isLarge === isSweep ? -1 : 1);
  const centerX = (offset * rx * y) / ry;
  const centerY = (-offset * ry * x) / rx;
  const start = Math.atan2((y - centerY) / ry, (x - centerX) / rx);
  let turn = Math.atan2((-y - centerY) / ry, (-x - centerX) / rx) - start;
  if (isSweep && turn < 0) turn += 2 * Math.PI;
  if (!isSweep && turn > 0) turn -= 2 * Math.PI;
  const middleX = cos * centerX - sin * centerY + (from[0] + to[0]) / 2;
  const middleY = sin * centerX + cos * centerY + (from[1] + to[1]) / 2;
  const lines = linesForTurn(turn, Math.max(rx, ry), tolerance);
  for (let line = 1; line < lines; line += 1) {
    const angle = start + (turn * line) / lines;
    const ex = rx * Math.cos(angle);
    const ey = ry * Math.sin(angle);
    points.push([middleX + cos * ex - sin * ey, middleY + sin * ex + cos * ey]);
  }
  points.push(to);
}

/** The lines of a path, at most `tolerance` away from its curves, or null when the path cannot be read. */
export function pathContours(data: string, tolerance: number): Contour[] | null {
  const commands = readCommands(data);
  if (!commands) return null;
  const contours: Contour[] = [];
  let contour: Contour = { points: [], closed: false };
  let current: Point = [0, 0];
  let control: Point = current;
  let previous = "";
  const begin = (at: Point): void => {
    contour = { points: [at], closed: false };
    contours.push(contour);
  };
  for (const { name, isRelative, values } of commands) {
    const [originX, originY] = isRelative ? current : [0, 0];
    const pointAt = (index: number): Point => [originX + values[index], originY + values[index + 1]];
    const mirrored = (after: string): Point => (after.includes(previous) ? [2 * current[0] - control[0], 2 * current[1] - control[1]] : current);
    if (contour.closed && name !== "M" && name !== "Z") begin(current);
    let end: Point;
    let nextControl: Point | null = null;
    switch (name) {
      case "M":
        end = pointAt(0);
        begin(end);
        break;
      case "L":
        end = pointAt(0);
        contour.points.push(end);
        break;
      case "H":
        end = [originX + values[0], current[1]];
        contour.points.push(end);
        break;
      case "V":
        end = [current[0], originY + values[0]];
        contour.points.push(end);
        break;
      case "C":
      case "S": {
        const first = name === "C" ? pointAt(0) : mirrored("CS");
        nextControl = pointAt(values.length - 4);
        end = pointAt(values.length - 2);
        addCubic(contour.points, current, first, nextControl, end, tolerance);
        break;
      }
      case "Q":
      case "T": {
        nextControl = name === "Q" ? pointAt(0) : mirrored("QT");
        end = pointAt(values.length - 2);
        const [x, y] = nextControl;
        const towards = (from: Point): Point => [from[0] + ((x - from[0]) * 2) / 3, from[1] + ((y - from[1]) * 2) / 3];
        addCubic(contour.points, current, towards(current), towards(end), end, tolerance);
        break;
      }
      case "A":
        end = pointAt(5);
        addArc(contour.points, current, values, end, tolerance);
        break;
      default:
        contour.closed = true;
        end = contour.points[0];
    }
    current = end;
    control = nextControl ?? end;
    previous = name;
  }
  return contours.filter(({ points, closed }) => closed || points.length > 1);
}
