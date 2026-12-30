// The box of an element: its fill, borders, corners and shadow.

import type { BoxShadow } from "../../../../core/design/model.ts";
import type { CapturedLayer } from "../../../../shared/live-protocol.ts";
import { type Color, gradientColor, mixed, parseShadow } from "./css-values.ts";
import { type Container, type Origin, placeIn, type Scan, type ScannedElement } from "./scan.ts";

interface Side {
  width: number;
  color: Color | null;
}

type Sides = Record<"top" | "right" | "bottom" | "left", Side>;

export interface BoxLook {
  fill: string | undefined;
  shadow: BoxShadow | null;
  sides: Sides;
  /** A border on every side, which a layer can have itself. */
  isFramed: boolean;
  /** Whether the element needs a layer of its own. */
  isBox: boolean;
}

function sidesOf({ style }: ScannedElement, scan: Scan): Sides {
  const side = (kind: string, width: string, color: string): Side => ({
    width: kind === "none" ? 0 : Number.parseFloat(width) || 0,
    color: scan.colorOf(color),
  });
  return {
    top: side(style.borderTopStyle, style.borderTopWidth, style.borderTopColor),
    right: side(style.borderRightStyle, style.borderRightWidth, style.borderRightColor),
    bottom: side(style.borderBottomStyle, style.borderBottomWidth, style.borderBottomColor),
    left: side(style.borderLeftStyle, style.borderLeftWidth, style.borderLeftColor),
  };
}

const isDrawn = ({ width, color }: Side): boolean => width > 0 && color !== null && color.alpha > 0;

function fillOf({ style, isShown }: ScannedElement, scan: Scan, below: string): string | undefined {
  if (!isShown) return undefined;
  const back = scan.colorOf(style.backgroundColor);
  const flat = back && back.alpha > 0 ? mixed(back, below) : undefined;
  const gradient = style.backgroundClip === "text" ? null : gradientColor(style.backgroundImage, scan.colorOf);
  return gradient ? mixed(gradient, flat ?? below) : flat;
}

/** `below` is the color behind the element. */
export function boxLookOf(scanned: ScannedElement, scan: Scan, below: string): BoxLook {
  const { style, isShown } = scanned;
  const fill = fillOf(scanned, scan, below);
  const shadow = parseShadow(style.boxShadow ?? "");
  const sides = sidesOf(scanned, scan);
  const isFramed = isShown && Object.values(sides).every(isDrawn);
  return { fill, shadow, sides, isFramed, isBox: fill !== undefined || isFramed || Number(style.opacity) < 1 || shadow !== null };
}

/** Borders on some sides only become thin boxes. */
export function addBorderLines(scan: Scan, { box, inner, behind, isShown, children }: Container, { sides, isFramed }: BoxLook): void {
  if (isFramed || !isShown) return;
  const { top, right, bottom, left } = sides;
  const across = { x: box.left, w: box.width };
  const down = { y: box.top, h: box.height };
  const lines = [
    { side: top, ...across, y: box.top, h: top.width },
    { side: right, ...down, x: box.right - right.width, w: right.width },
    { side: bottom, ...across, y: box.bottom - bottom.width, h: bottom.width },
    { side: left, ...down, x: box.left, w: left.width },
  ];
  for (const { side, x, y, w, h } of lines) {
    if (!isDrawn(side)) continue;
    scan.count += 1;
    children.push({ kind: "box", name: "Line", x: x - inner.x, y: y - inner.y, w, h, fill: mixed(side.color!, behind) });
  }
}

export function boxLayer({ style, box, name, selector, behind, children }: Container, origin: Origin, look: BoxLook): CapturedLayer {
  const { fill, shadow, sides, isFramed } = look;
  const opacity = Number(style.opacity);
  const radius = Number.parseFloat(style.borderTopLeftRadius) || 0;
  return {
    ...placeIn(box, origin),
    name,
    selector,
    kind: "box",
    children,
    ...(fill ? { fill } : {}),
    ...(isFramed ? { border: { color: mixed(sides.top.color!, behind), width: sides.top.width } } : {}),
    ...(shadow ? { shadow } : {}),
    ...(radius > 0 ? { radius: Math.min(radius, box.width / 2, box.height / 2) } : {}),
    ...(opacity < 1 ? { opacity } : {}),
  };
}
