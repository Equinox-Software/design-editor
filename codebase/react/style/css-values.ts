// The values of CSS properties, as sx, inline styles and classes write them.

import type { Border, BoxShadow } from "../../../src/core/design/model.ts";
import type { Primitive } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import { resolveThemeColor } from "../theme.ts";
import type { BoxStyle } from "./box-style.ts";

/** What a plain number and a number without a unit count as. */
interface Units {
  /** Pixels of one step of the theme's spacing. */
  spacing?: number;
  /** Numbers in texts are pixels, whatever the spacing. */
  css?: boolean;
}

export function pixels(value: Primitive | undefined, { spacing, css = false }: Units = {}): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value * (spacing ?? 1) : undefined;
  const match = typeof value === "string" ? value.trim().match(/^(-?\d+(?:\.\d+)?)(px|rem|em|)$/) : null;
  if (!match) return undefined;
  const number = Number(match[1]);
  if (match[2] === "rem" || match[2] === "em") return number * 16;
  return match[2] === "" && spacing !== undefined && !css ? number * spacing : number;
}

export function widthValue(value: Primitive | undefined): { width?: number; widthPercent?: number; fullWidth?: boolean } {
  if (value === undefined || typeof value === "boolean") return {};
  if (typeof value === "number") return Number.isFinite(value) ? { width: value } : {};
  const text = value.trim();
  if (text === "100%" || text === "full") return { fullWidth: true, widthPercent: 100 };
  const percent = text.match(/^(\d+(?:\.\d+)?)%$/);
  if (percent) return { widthPercent: Number(percent[1]), ...(Number(percent[1]) >= 100 ? { fullWidth: true } : {}) };
  const px = pixels(text);
  return px !== undefined ? { width: px } : {};
}

export function parseShadow(token: string | undefined, ctx: RenderContext): BoxShadow | null | undefined {
  if (token === undefined) return undefined;
  const text = token.trim().replace(/^["']|["']$/g, "");
  if (!text) return undefined;
  if (text === "none") return null;
  if (/^(sm|md|lg|xl|2xl)$/.test(text) || text === "shadow") {
    const base = ctx.theme.cardShadow;
    if (text === "sm" || text === "shadow") return { ...base, y: 1, blur: 3, color: "#0000001A" };
    if (text === "lg") return { ...base, y: 6, blur: 16, color: "#00000024" };
    return base;
  }
  const numbers = [...text.matchAll(/(-?\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]));
  if (numbers.length >= 2) {
    const [x, y, blur = 0, spread = 0] = numbers;
    const colorToken = text
      .replace(/(-?\d+(?:\.\d+)?)px/g, "")
      .replace(/\b(?:solid|inset)\b/g, "")
      .trim()
      .split(/\s+/)
      .find(Boolean);
    const color = resolveThemeColor(colorToken, ctx) ?? ctx.theme.cardShadow.color;
    return { x, y, blur, spread, color: color === "none" ? "#00000000" : color };
  }
  return undefined;
}

export function parseBorder(text: string | undefined, ctx: RenderContext): Border | null | undefined {
  if (text === undefined) return undefined;
  const value = text.trim().replace(/^["']|["']$/g, "");
  if (!value) return undefined;
  if (value === "none" || value === "0" || value === "0px") return null;
  const widthMatch = value.match(/(\d+(?:\.\d+)?)px/);
  const width = widthMatch ? Number(widthMatch[1]) : 1;
  const colorToken = value
    .replace(/\d+(?:\.\d+)?px/g, "")
    .replace(/\b(?:solid|dashed|dotted|double)\b/g, "")
    .trim()
    .split(/\s+/)
    .find(Boolean);
  const color = resolveThemeColor(colorToken, ctx) ?? ctx.theme.border;
  return { color: color === "none" ? ctx.theme.border : color, width };
}

type Words<Result extends string> = Record<string, Result>;

const wordOf = <Result extends string>(words: Words<Result>, value: Primitive | undefined): Result | undefined =>
  typeof value === "string" && Object.hasOwn(words, value) ? words[value] : undefined;

const DIRECTIONS: Words<"row" | "column"> = { row: "row", "row-reverse": "row", column: "column", "column-reverse": "column" };
const ALIGNMENTS: Words<NonNullable<BoxStyle["align"]>> = {
  center: "center",
  "flex-end": "end",
  end: "end",
  "flex-start": "start",
  start: "start",
  baseline: "start",
  stretch: "stretch",
};
const JUSTIFICATIONS: Words<NonNullable<BoxStyle["justify"]>> = {
  center: "center",
  "flex-end": "end",
  end: "end",
  right: "end",
  "space-between": "between",
  between: "between",
  "flex-start": "start",
  start: "start",
  left: "start",
};
const TEXT_ALIGNMENTS: Words<NonNullable<BoxStyle["textAlign"]>> = { center: "center", right: "right", end: "right", left: "left", start: "left" };

export const directionValue = (value: Primitive | undefined): BoxStyle["dir"] => wordOf(DIRECTIONS, value);
export const alignValue = (value: Primitive | undefined): BoxStyle["align"] => wordOf(ALIGNMENTS, value);
export const justifyValue = (value: Primitive | undefined): BoxStyle["justify"] => wordOf(JUSTIFICATIONS, value);
export const textAlignValue = (value: Primitive | undefined): BoxStyle["textAlign"] => wordOf(TEXT_ALIGNMENTS, value);

const WEIGHTS: Record<string, number> = { bold: 700, semibold: 600, medium: 500, normal: 400, light: 300 };

export function weightValue(value: Primitive | undefined): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  if (/^\d{3}$/.test(value)) return Number(value);
  return Object.hasOwn(WEIGHTS, value) ? WEIGHTS[value] : undefined;
}
