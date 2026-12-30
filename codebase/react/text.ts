// Texts and icons.

import { createNode, type DesignNode } from "../../src/core/design/model.ts";
import { muiIcon } from "../../src/core/icons/mui-icons.ts";
import { estimateTextWidth, wrapText } from "../../src/exchange/image/export-image.ts";
import type { JsxElement } from "./jsx-tree.ts";
import { elementText, formattedMessageText, type RenderContext, stringAttr } from "./context.ts";
import { type BoxStyle, boxStyleOf, textAlignValue } from "./style.ts";
import { resolveThemeColor } from "./theme.ts";

export function iconNode(name: string, iconName: string, size: number, color: string, x = 0, y = 0): DesignNode {
  return createNode("icon", {
    name,
    x,
    y,
    w: size,
    h: size,
    icon: muiIcon(iconName),
    textColor: color,
  });
}

export function textHeightOf(value: string, width: number, fontSize: number, fontWeight: number): number {
  const lines = wrapText(value, Math.max(1, width), fontSize, fontWeight);
  return Math.max(Math.ceil(fontSize * 1.3), lines.length * Math.ceil(fontSize * 1.3));
}

export function textWidthOf(value: string, fontSize: number, fontWeight: number): number {
  const lines = value.split("\n");
  return Math.ceil(Math.max(0, ...lines.map((line) => estimateTextWidth(line, fontSize, fontWeight)))) + 2;
}

export function lineHeight(fontSize: number): number {
  return Math.ceil(fontSize * 1.3);
}

export function makeText(
  value: string,
  width: number,
  fontSize: number,
  fontWeight: number,
  color: string,
  align: "left" | "center" | "right",
  name?: string,
): DesignNode {
  const w = Math.max(1, Math.round(width));
  return createNode("text", {
    name: (name ?? value).slice(0, 48) || "Text",
    text: value,
    x: 0,
    y: 0,
    w,
    h: Math.max(lineHeight(fontSize), textHeightOf(value, w, fontSize, fontWeight)),
    fill: "none",
    radius: 0,
    fontSize: Math.round(fontSize),
    fontWeight,
    textColor: color,
    align,
  });
}

const HTML_TEXT: Record<string, [number, number]> = {
  h1: [32, 700],
  h2: [28, 700],
  h3: [24, 600],
  h4: [20, 600],
  h5: [18, 600],
  h6: [16, 600],
  p: [16, 400],
  span: [16, 400],
  label: [14, 500],
  strong: [16, 700],
  b: [16, 700],
  em: [16, 400],
  i: [16, 400],
  small: [12, 400],
  code: [13, 400],
  pre: [13, 400],
  a: [16, 500],
  legend: [16, 600],
  summary: [16, 600],
  dt: [14, 600],
  dd: [14, 400],
  figcaption: [13, 400],
  time: [13, 400],
  mark: [16, 400],
  blockquote: [16, 400],
  q: [16, 400],
  abbr: [16, 400],
  cite: [16, 400],
  kbd: [13, 400],
  samp: [13, 400],
  sub: [12, 400],
  sup: [12, 400],
  caption: [13, 400],
};

const MUI_VARIANTS: Record<string, [number, number]> = {
  h1: [34, 700],
  h2: [30, 700],
  h3: [26, 600],
  h4: [22, 600],
  h5: [18, 600],
  h6: [16, 600],
  subtitle1: [16, 500],
  subtitle2: [14, 600],
  body1: [16, 400],
  body2: [14, 400],
  caption: [12, 400],
  overline: [12, 600],
  button: [14, 600],
  inherit: [16, 400],
};

export function isTextTag(tag: string): boolean {
  return (
    tag === "Typography" ||
    tag === "FormattedMessage" ||
    tag === "Link" ||
    tag === "DialogContentText" ||
    tag === "FormLabel" ||
    tag === "InputLabel" ||
    tag === "FormHelperText" ||
    tag === "ListSubheader" ||
    tag in HTML_TEXT
  );
}

interface TextInfo {
  value: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  align: "left" | "center" | "right";
  style: BoxStyle;
  uppercase: boolean;
}

export function textInfoFor(element: JsxElement, ctx: RenderContext): TextInfo | null {
  const tag = element.tag;
  if (!isTextTag(tag)) return null;
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  let value: string;
  let fontSize = ctx.fontSize ?? 16;
  let fontWeight = ctx.fontWeight ?? 400;
  let color = ctx.color ?? ctx.theme.text;
  let align: "left" | "center" | "right" = ctx.align ?? "left";
  let uppercase = false;
  if (tag === "Typography") {
    const variant = stringAttr(element, "variant") ?? "body1";
    const [size, weight] = MUI_VARIANTS[variant] ?? MUI_VARIANTS.body1;
    fontSize = size;
    fontWeight = weight;
    uppercase = variant === "overline";
    value = elementText(element, ctx);
  } else if (tag === "FormattedMessage") {
    value = formattedMessageText(element, ctx);
  } else if (tag === "DialogContentText") {
    value = elementText(element, ctx);
    fontSize = 14;
    fontWeight = 400;
    color = ctx.theme.muted;
  } else if (tag === "Link") {
    value = elementText(element, ctx);
    fontSize = 16;
    fontWeight = 500;
    color = ctx.theme.primary;
  } else if (tag === "FormLabel" || tag === "InputLabel") {
    value = elementText(element, ctx);
    fontSize = 14;
    fontWeight = 500;
    color = ctx.theme.text;
  } else if (tag === "FormHelperText") {
    value = elementText(element, ctx);
    fontSize = 12;
    fontWeight = 400;
    color = ctx.theme.muted;
  } else if (tag === "ListSubheader") {
    value = elementText(element, ctx);
    fontSize = 12;
    fontWeight = 600;
    color = ctx.theme.muted;
  } else {
    const [size, weight] = HTML_TEXT[tag] ?? [16, 400];
    fontSize = size;
    fontWeight = weight;
    value = elementText(element, ctx);
    if (tag === "a") color = ctx.theme.primary;
    if (tag === "code" || tag === "kbd" || tag === "samp") color = ctx.theme.muted;
  }
  if (!value.trim()) return null;
  if (style.color !== undefined) color = style.color;
  if (style.fontSize !== undefined) fontSize = style.fontSize;
  if (style.fontWeight !== undefined) fontWeight = style.fontWeight;
  if (style.textAlign !== undefined) align = style.textAlign;
  const alignAttr = textAlignValue(stringAttr(element, "align"));
  if (alignAttr) align = alignAttr;
  const colorAttr = stringAttr(element, "color");
  if (colorAttr) {
    const resolved = resolveThemeColor(colorAttr, ctx);
    if (resolved && resolved !== "none") color = resolved;
  }
  if (uppercase) value = value.toUpperCase();
  return { value, fontSize, fontWeight, color, align, style, uppercase };
}

export function renderTextElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const info = textInfoFor(element, ctx);
  if (!info) return null;
  const node = makeText(info.value, width, info.fontSize, info.fontWeight, info.color, info.align);
  if (info.style.opacity !== undefined) node.opacity = info.style.opacity;
  return node;
}
