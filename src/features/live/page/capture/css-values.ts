// Reads computed CSS values: colors, gradients and shadows.

import type { BoxShadow } from "../../../../core/design/model.ts";

/** "#RRGGBB" and how opaque a color is. */
export interface Color {
  hex: string;
  alpha: number;
}

export type ColorReader = (value: string) => Color | null;

const COLOR_FUNCTIONS = "color|okl(?:ch|ab)|l(?:ch|ab)|hsla?";

const hexByte = (value: number): string => value.toString(16).padStart(2, "0");
const channelsOf = (hex: string): number[] => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

export function readColor(value: string): Color | null {
  const parts = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+)(%?))?\s*\)$/);
  if (!parts) return /^#[0-9a-f]{6}$/i.test(value) ? { hex: value.toUpperCase(), alpha: 1 } : null;
  const channels = parts.slice(1, 4).map((part) => hexByte(Math.min(255, Math.round(Number(part)))));
  return { hex: `#${channels.join("")}`.toUpperCase(), alpha: parts[4] === undefined ? 1 : Number(parts[4]) / (parts[5] ? 100 : 1) };
}

/** The color a see-through one has in front of another. */
export function mixed(top: Color, below: string): string {
  if (top.alpha >= 1) return top.hex;
  const behind = channelsOf(below);
  const channels = channelsOf(top.hex).map((channel, index) => hexByte(Math.round(channel * top.alpha + behind[index] * (1 - top.alpha))));
  return `#${channels.join("")}`.toUpperCase();
}

/** Also reads the colors only a browser can, such as `oklch()` and `color-mix()`. */
export function createColorReader(doc: Document): ColorReader {
  const known = new Map<string, Color | null>();
  let paper: CanvasRenderingContext2D | null | undefined;
  const paint: ColorReader = (value) => {
    if (!new RegExp(`^(?:${COLOR_FUNCTIONS})\\(`).test(value)) return null;
    paper ??= Object.assign(doc.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    if (!paper) return null;
    paper.clearRect(0, 0, 1, 1);
    paper.fillStyle = value;
    paper.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = paper.getImageData(0, 0, 1, 1).data;
    return readColor(`rgba(${red}, ${green}, ${blue}, ${alpha / 255})`);
  };
  return (value) => {
    if (!known.has(value)) known.set(value, readColor(value) ?? paint(value));
    return known.get(value)!;
  };
}

/** Splits a list at the commas that are not inside of brackets. */
function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth = Math.max(0, depth - 1);
    else if (char === "," && depth === 0) {
      parts.push(value.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}

/** The one color that comes closest to a gradient, which a layer cannot have. */
export function gradientColor(image: string, read: ColorReader): Color | null {
  if (!/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/.test(image)) return null;
  const stops = [...splitTopLevel(image)[0].matchAll(new RegExp(`(?:rgba?|${COLOR_FUNCTIONS})\\([^()]*\\)`, "g"))]
    .map(([color]) => read(color))
    .filter((color) => color !== null);
  const alpha = stops.reduce((sum, stop) => sum + stop.alpha, 0);
  if (alpha === 0) return null;
  const channels = [0, 1, 2].map((at) => stops.reduce((sum, stop) => sum + channelsOf(stop.hex)[at] * stop.alpha, 0) / alpha);
  return readColor(`rgba(${channels.map(Math.round).join(", ")}, ${alpha / stops.length})`);
}

/** Parses the first outer CSS box-shadow into the design model shape. */
export function parseShadow(value: string): BoxShadow | null {
  if (!value || value === "none") return null;
  const first = splitTopLevel(value)[0]?.trim();
  if (!first || first.includes("inset")) return null;
  const [colorText] = first.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/i) ?? [];
  const color = colorText ? readColor(colorText) : null;
  if (!colorText || !color) return null;
  const numbers = [...first.replace(colorText, " ").matchAll(/-?[\d.]+(?:px)?/g)].map(([text]) => Number.parseFloat(text)).filter(Number.isFinite);
  if (numbers.length < 2) return null;
  const [x, y, blur = 0, spread = 0] = numbers;
  const opacity = color.alpha < 1 ? hexByte(Math.round(Math.max(0, Math.min(1, color.alpha)) * 255)).toUpperCase() : "";
  return { x, y, blur, spread, color: `${color.hex}${opacity}` };
}
