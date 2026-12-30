// What the classes of Tailwind do to a box style.

import type { RenderContext } from "../context.ts";
import { resolveThemeColor } from "../theme.ts";
import type { BoxStyle } from "./box-style.ts";
import { parseShadow } from "./css-values.ts";
import { applyPadding } from "./properties.ts";

type ClassEffect = (style: BoxStyle, ctx: RenderContext) => void;

/** Classes that always mean the same. */
const CLASSES: Record<string, Partial<BoxStyle>> = {
  hidden: { hidden: true },
  grid: { grid: true },
  "inline-grid": { grid: true },
  "flex-row": { dir: "row" },
  "flex-row-reverse": { dir: "row" },
  "flex-col": { dir: "column" },
  "flex-col-reverse": { dir: "column" },
  "flex-wrap": { wrap: true },
  "items-center": { align: "center" },
  "items-start": { align: "start" },
  "items-end": { align: "end" },
  "items-stretch": { align: "stretch" },
  "justify-center": { justify: "center" },
  "justify-end": { justify: "end" },
  "justify-between": { justify: "between" },
  "justify-start": { justify: "start" },
  "w-full": { fullWidth: true },
  "h-full": { height: undefined },
  "font-bold": { fontWeight: 700 },
  "font-semibold": { fontWeight: 600 },
  "font-medium": { fontWeight: 500 },
  "font-normal": { fontWeight: 400 },
  "font-light": { fontWeight: 300 },
  "text-left": { textAlign: "left" },
  "text-center": { textAlign: "center" },
  "text-right": { textAlign: "right" },
  "text-xs": { fontSize: 12 },
  "text-sm": { fontSize: 14 },
  "text-base": { fontSize: 16 },
  "text-lg": { fontSize: 18 },
  "text-xl": { fontSize: 20 },
  "text-2xl": { fontSize: 24 },
  "text-3xl": { fontSize: 30 },
  "text-4xl": { fontSize: 36 },
  "text-5xl": { fontSize: 48 },
  "shadow-none": { shadow: null },
  "shadow-inner": {},
  "shadow-ring": {},
  "border-none": { border: null },
  "border-0": { border: null },
  rounded: { radius: 4 },
  "rounded-sm": { radius: 2 },
  "rounded-md": { radius: 6 },
  "rounded-lg": { radius: 8 },
  "rounded-xl": { radius: 12 },
  "rounded-2xl": { radius: 16 },
  "rounded-3xl": { radius: 24 },
  "rounded-full": { radius: 999 },
  "rounded-none": { radius: 0 },
  grow: { flex: 1 },
  "flex-1": { flex: 1 },
  "flex-auto": { flex: 1 },
  "flex-none": { flex: 0 },
};

const startRow: ClassEffect = (style) => {
  style.dir ??= "row";
};
const addBorder: ClassEffect = (style, { theme }) => {
  style.border ??= { color: theme.border, width: 1 };
};

/** Classes whose effect depends on what is there already. */
const EFFECTS: Record<string, ClassEffect> = {
  flex: startRow,
  "inline-flex": startRow,
  border: addBorder,
  "border-solid": addBorder,
  "border-dashed": addBorder,
};

/** Pixels of one step in the scale of Tailwind. */
const STEP = 4;

/** Classes with a value in their name; the first pattern that fits decides. */
const PATTERNS: Array<[pattern: RegExp, apply: (style: BoxStyle, match: string[], ctx: RenderContext) => void]> = [
  [
    /^shadow(?:-(.+))?$/,
    (style, [, size = "sm"], ctx) => {
      const shadow = parseShadow(size, ctx);
      if (shadow !== undefined) style.shadow = shadow;
    },
  ],
  [/^border-([1248])$/, (style, [, width], { theme }) => void (style.border = { color: style.border?.color ?? theme.border, width: Number(width) })],
  [
    /^border-(.+)$/,
    (style, [, name], ctx) => {
      const color = resolveThemeColor(name, ctx);
      if (color && color !== "none") style.border = { color, width: style.border?.width ?? 1 };
    },
  ],
  [/^bg-(.+)$/, (style, [, name], ctx) => void (style.fill = resolveThemeColor(name, ctx) ?? style.fill)],
  [
    /^text-(.+)$/,
    (style, [, name], ctx) => {
      const color = resolveThemeColor(name, ctx);
      if (color && color !== "none") style.color = color;
    },
  ],
  [/^opacity-(\d+)$/, (style, [, percent]) => void (style.opacity = Number(percent) / 100)],
  [/^grid-cols-(\d+)$/, (style, [, count]) => void (style.columns = Number(count))],
  [
    /^(?:gap|gap-x|gap-y|space-x|space-y)-(\d+(?:\.\d+)?)$/,
    (style, [token, steps]) => {
      style.gap = Number(steps) * STEP;
      if (token.startsWith("space-")) style.dir ??= token.startsWith("space-y") ? "column" : "row";
    },
  ],
  [/^(p|px|py|pt|pb|pl|pr)-(\d+(?:\.\d+)?)$/, (style, [, name, steps]) => applyPadding(style, name, Number(steps) * STEP)],
  [/^w-(\d+(?:\.\d+)?)$/, (style, [, steps]) => void (style.width = Number(steps) * STEP)],
  [/^h-(\d+(?:\.\d+)?)$/, (style, [, steps]) => void (style.height = Number(steps) * STEP)],
  [
    /^w-(\d+)\/(\d+)$/,
    (style, [, part, whole]) => {
      style.widthPercent = (Number(part) / Number(whole)) * 100;
      if (style.widthPercent >= 100) style.fullWidth = true;
    },
  ],
];

export function applyClass(style: BoxStyle, token: string, ctx: RenderContext): void {
  if (Object.hasOwn(CLASSES, token)) Object.assign(style, CLASSES[token]);
  else if (Object.hasOwn(EFFECTS, token)) EFFECTS[token](style, ctx);
  else {
    for (const [pattern, apply] of PATTERNS) {
      const match = pattern.exec(token);
      if (match) return apply(style, match, ctx);
    }
  }
}
