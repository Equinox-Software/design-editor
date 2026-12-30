// What the properties of sx, inline styles and system props do to a box style.

import type { Primitive } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import { resolveThemeColor } from "../theme.ts";
import type { BoxStyle } from "./box-style.ts";
import { alignValue, directionValue, justifyValue, parseBorder, parseShadow, pixels, textAlignValue, weightValue, widthValue } from "./css-values.ts";

interface PropertyUse {
  ctx: RenderContext;
  /** Pixels a plain number of the spacing properties stands for. */
  spacing?: number;
}

type Property = (style: BoxStyle, value: Primitive, use: PropertyUse) => void;

type Sides = Array<0 | 1 | 2 | 3>;

/** The sides each padding property sets: top, right, bottom, left. */
const PADDINGS: Record<string, Sides> = {
  p: [0, 1, 2, 3],
  px: [1, 3],
  py: [0, 2],
  pt: [0],
  pr: [1],
  pb: [2],
  pl: [3],
};

/** The names CSS has for them, which are not measured in steps of the spacing. */
const CSS_PADDINGS: Record<string, Sides> = {
  padding: PADDINGS.p,
  paddingX: PADDINGS.px,
  paddingInline: PADDINGS.px,
  paddingY: PADDINGS.py,
  paddingBlock: PADDINGS.py,
  paddingTop: PADDINGS.pt,
  paddingRight: PADDINGS.pr,
  paddingBottom: PADDINGS.pb,
  paddingLeft: PADDINGS.pl,
};

function setSides(style: BoxStyle, sides: Sides, value: number | undefined): void {
  if (value !== undefined) for (const side of sides) style.pad[side] = value;
}

/** Sets the padding a short name such as "px" stands for. */
export const applyPadding = (style: BoxStyle, name: string, value: number): void => setSides(style, PADDINGS[name] ?? [], value);

const setGap: Property = (style, value, { spacing }) => {
  style.gap = pixels(value, { spacing }) ?? style.gap;
};

const setBackground: Property = (style, value, { ctx }) => {
  const token = String(value);
  if (!token.includes("(") || /^rgba?\(/.test(token)) style.fill = resolveThemeColor(token, ctx) ?? style.fill;
};

const setFlex: Property = (style, value) => {
  if (typeof value === "number") style.flex = value;
  else if (value === "none") style.flex = 0;
  else if (value === "auto") style.flex = 1;
  else if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) style.flex = Number(value);
  else if (typeof value === "string" && /^\d+\s+\d+\s+/.test(value)) style.flex = Number(value.split(/\s+/)[0]) || 1;
};

const PROPERTIES: Record<string, Property> = {
  ...Object.fromEntries(
    Object.entries(PADDINGS).map(([name, sides]): [string, Property] => [
      name,
      (style, value, { spacing }) => setSides(style, sides, pixels(value, { spacing })),
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(CSS_PADDINGS).map(([name, sides]): [string, Property] => [name, (style, value) => setSides(style, sides, pixels(value))]),
  ),
  display(style, value) {
    if (value === "flex" || value === "inline-flex") style.dir ??= "row";
    else if (value === "grid" || value === "inline-grid") style.grid = true;
    else if (value === "none") style.hidden = true;
    else if (value === "block" || value === "inline-block" || value === "inline") style.dir ??= "column";
  },
  flexDirection(style, value) {
    style.dir = directionValue(value) ?? style.dir;
  },
  flexWrap(style, value) {
    style.wrap = value === "wrap" || value === "wrap-reverse";
  },
  flexFlow(style, value) {
    if (String(value).includes("row")) style.dir = "row";
    if (String(value).includes("column")) style.dir = "column";
  },
  gap: setGap,
  columnGap: setGap,
  rowGap: setGap,
  gridTemplateColumns(style, value) {
    const text = String(value);
    const repeat = text.match(/repeat\(\s*(\d+)/);
    const tracks = text.split(/\s+/).filter((part) => part && !part.includes("auto"));
    style.columns = repeat ? Number(repeat[1]) : tracks.length || undefined;
  },
  bgcolor: setBackground,
  backgroundColor: setBackground,
  background: setBackground,
  color(style, value, { ctx }) {
    style.color = resolveThemeColor(String(value), ctx) ?? style.color;
  },
  borderRadius(style, value) {
    style.radius = pixels(value, { spacing: 0, css: true }) ?? style.radius;
  },
  border(style, value, { ctx }) {
    const border = parseBorder(String(value), ctx);
    if (border !== undefined) style.border = border;
  },
  boxShadow(style, value, { ctx }) {
    const shadow = parseShadow(String(value), ctx);
    if (shadow !== undefined) style.shadow = shadow;
  },
  fontSize(style, value) {
    style.fontSize = pixels(value) ?? style.fontSize;
  },
  fontWeight(style, value) {
    style.fontWeight = weightValue(value) ?? style.fontWeight;
  },
  textAlign(style, value) {
    style.textAlign = textAlignValue(value) ?? style.textAlign;
  },
  width(style, value) {
    Object.assign(style, widthValue(value));
  },
  height(style, value) {
    style.height = pixels(value) ?? style.height;
  },
  flex: setFlex,
  flexGrow: setFlex,
  alignItems(style, value) {
    style.align = alignValue(value) ?? style.align;
  },
  alignSelf(style, value) {
    if (value === "center") style.align = "center";
  },
  justifyContent(style, value) {
    style.justify = justifyValue(value) ?? style.justify;
  },
  opacity(style, value) {
    if (Number.isFinite(Number(value))) style.opacity = Number(value);
  },
  hidden(style, value) {
    if (value === true) style.hidden = true;
  },
};

export function applyProperty(style: BoxStyle, name: string, value: Primitive | undefined, use: PropertyUse): void {
  if (value !== undefined && Object.hasOwn(PROPERTIES, name)) PROPERTIES[name](style, value, use);
}
