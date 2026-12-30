// Texts and icons.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { muiIcon } from "../../../src/core/icons/mui-icons.ts";
import { estimateTextWidth, wrapText } from "../../../src/exchange/image/export-image.ts";
import { stringAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import type { JsxElement } from "../jsx/tree.ts";
import { type BoxStyle, faded } from "../style/box-style.ts";
import { textAlignValue } from "../style/css-values.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { elementText } from "../texts.ts";
import { resolveThemeColor } from "../theme.ts";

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

interface TextLook {
  fontSize: number;
  fontWeight: number;
  color?: "text" | "muted" | "primary";
}

/** Texts of the component libraries that look the same everywhere. */
const TEXT_COMPONENTS: Record<string, TextLook> = {
  DialogContentText: { fontSize: 14, fontWeight: 400, color: "muted" },
  Link: { fontSize: 16, fontWeight: 500, color: "primary" },
  FormLabel: { fontSize: 14, fontWeight: 500, color: "text" },
  InputLabel: { fontSize: 14, fontWeight: 500, color: "text" },
  FormHelperText: { fontSize: 12, fontWeight: 400, color: "muted" },
  ListSubheader: { fontSize: 12, fontWeight: 600, color: "muted" },
};

export const isTextTag = (tag: string): boolean =>
  tag === "Typography" || tag === "FormattedMessage" || Object.hasOwn(TEXT_COMPONENTS, tag) || Object.hasOwn(HTML_TEXT, tag);

/** How a text element looks before its own styles. */
function lookOf(element: JsxElement, ctx: RenderContext): TextLook {
  const { tag } = element;
  if (Object.hasOwn(TEXT_COMPONENTS, tag)) return TEXT_COMPONENTS[tag];
  if (tag === "FormattedMessage") return { fontSize: ctx.fontSize ?? 16, fontWeight: ctx.fontWeight ?? 400 };
  if (tag === "Typography") {
    const [fontSize, fontWeight] = MUI_VARIANTS[stringAttr(element, "variant") ?? "body1"] ?? MUI_VARIANTS.body1;
    return { fontSize, fontWeight };
  }
  const [fontSize, fontWeight] = HTML_TEXT[tag];
  return { fontSize, fontWeight, color: tag === "a" ? "primary" : /^(code|kbd|samp)$/.test(tag) ? "muted" : undefined };
}

interface TextInfo {
  value: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  align: "left" | "center" | "right";
  style: BoxStyle;
}

export function textInfoFor(element: JsxElement, ctx: RenderContext): TextInfo | null {
  if (!isTextTag(element.tag)) return null;
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const value = elementText(element, ctx);
  if (!value.trim()) return null;
  const look = lookOf(element, ctx);
  const ownColor = resolveThemeColor(stringAttr(element, "color"), ctx);
  const isUppercase = element.tag === "Typography" && stringAttr(element, "variant") === "overline";
  return {
    value: isUppercase ? value.toUpperCase() : value,
    fontSize: style.fontSize ?? look.fontSize,
    fontWeight: style.fontWeight ?? look.fontWeight,
    color: ownColor && ownColor !== "none" ? ownColor : (style.color ?? (look.color ? ctx.theme[look.color] : (ctx.color ?? ctx.theme.text))),
    align: textAlignValue(stringAttr(element, "align")) ?? style.textAlign ?? ctx.align ?? "left",
    style,
  };
}

export function renderTextElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const info = textInfoFor(element, ctx);
  return info && faded(makeText(info.value, width, info.fontSize, info.fontWeight, info.color, info.align), info.style);
}
