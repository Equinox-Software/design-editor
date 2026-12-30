// Buttons of all component libraries.

import { type Border, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { humanize } from "../../src/core/jsonforms/schema.ts";
import type { JsxElement } from "./jsx-tree.ts";
import { boolAttr, elementText, iconNameFor, type RenderContext, stringAttr, stringAttrText } from "./context.ts";
import { type BoxStyle, boxStyleOf } from "./style.ts";
import { iconNode, makeText, textHeightOf, textWidthOf } from "./text.ts";
import { resolveThemeColor } from "./theme.ts";

// ------------------------------------------------------------ controls and small parts

export function elementIconName(element: JsxElement): string | null {
  const direct = iconNameFor(element);
  if (direct) return direct;
  if (element.tag === "Icon" || element.tag === "SvgIcon") {
    for (const child of element.children)
      if (child.kind === "element") {
        const name = iconNameFor(child);
        if (name) return name;
      }
  }
  return null;
}

function attrIconName(element: JsxElement, ...names: string[]): string | null {
  for (const name of names) {
    const value = element.attrs[name];
    if (value?.kind === "jsx") {
      const found = elementIconName(value.node);
      if (found) return found;
    }
  }
  return null;
}

export function classColorIntent(style: BoxStyle, ctx: RenderContext): string | undefined {
  for (const token of style.classes) {
    const match = token.match(/^(?:btn|alert|badge|bg|text|border)-(primary|secondary|accent|neutral|info|success|warning|error|danger)$/);
    if (match) return resolveThemeColor(match[1], ctx);
    if (token === "btn-ghost") return undefined;
  }
  return undefined;
}

export function hasButtonClass(style: BoxStyle): boolean {
  return style.classes.includes("btn") || style.classes.some((token) => token.startsWith("btn-"));
}

interface ButtonInfo {
  kind: "button" | "icon" | "fab";
  label: string;
  icon: string | null;
  variant: "contained" | "outlined" | "text";
  fill: string;
  border: Border | null;
  textColor: string;
  radius: number;
  height: number;
  fontSize: number;
  fontWeight: number;
  fullWidth: boolean;
  width: number;
  paddingX: number;
  style: BoxStyle;
  component: string;
}

export function buttonMetrics(element: JsxElement, ctx: RenderContext): ButtonInfo {
  const tag = element.tag;
  const kind: ButtonInfo["kind"] = tag === "IconButton" ? "icon" : tag === "Fab" ? "fab" : "button";
  const style = boxStyleOf(element, ctx, { dir: "row", gap: 0, align: "center", justify: "center" });
  const label = elementText(element, ctx).trim() || (element.tag === "input" ? (stringAttrText(element, ctx, "value") ?? "") : "");
  const visibleLabel = kind === "icon" ? "" : label;
  const icon = attrIconName(element, "startIcon", "endIcon") ?? firstChildIcon(element);
  const classes = new Set(style.classes);
  const colorAttr = stringAttr(element, "color");
  const classAccent = classColorIntent(style, ctx);
  const daisyDefault = ctx.framework === "daisyui" && classes.has("btn");
  const colorIntent =
    Boolean(colorAttr) ||
    Boolean(classAccent) ||
    [...classes].some((token) => /^btn-(primary|secondary|accent|neutral|error|warning|success|info)$/.test(token));
  const accent = resolveThemeColor(colorAttr, ctx) ?? classAccent ?? ctx.theme.primary;
  let variant: ButtonInfo["variant"];
  const variantAttr = stringAttr(element, "variant");
  if (classes.has("btn-ghost") || classes.has("btn-link")) variant = "text";
  else if ([...classes].some((token) => token === "btn-outline" || token.startsWith("btn-outline-"))) variant = "outlined";
  else if (variantAttr === "contained" || variantAttr === "outlined" || variantAttr === "text") variant = variantAttr;
  else if (kind === "icon") variant = "text";
  else if (classes.has("btn")) variant = "contained";
  else if (ctx.framework === "mui") variant = "text";
  else variant = "contained";

  const sizeAttr = stringAttr(element, "size");
  let height = style.height ?? ctx.theme.buttonHeight;
  if (kind === "icon") height = style.height ?? (sizeAttr === "small" ? 32 : sizeAttr === "large" ? 48 : 40);
  else if (kind === "fab") height = style.height ?? 48;
  else if (classes.has("btn-sm") || sizeAttr === "small") height = style.height ?? 32;
  else if (classes.has("btn-lg") || sizeAttr === "large") height = style.height ?? 48;

  let fill = style.fill;
  let border = style.border;
  let textColor: string;
  if (variant === "contained") {
    const neutral = daisyDefault && !colorIntent;
    fill ??= neutral ? ctx.theme.subtle : accent;
    border = border !== undefined ? border : neutral ? { color: ctx.theme.border, width: 1 } : null;
    textColor = neutral ? ctx.theme.text : ctx.theme.onPrimary;
  } else if (variant === "outlined") {
    fill ??= ctx.theme.surface;
    border = border !== undefined ? border : { color: accent, width: 1 };
    textColor = accent;
  } else {
    fill ??= "none";
    border = border !== undefined ? border : null;
    textColor = kind === "icon" && !colorIntent ? (ctx.color ?? ctx.theme.text) : accent;
  }
  if (style.color !== undefined && style.color !== accent) textColor = style.color;
  if (style.color !== undefined && colorIntent && style.color === accent) {
    // Semantic color prop is not an explicit text color.
    textColor = variant === "contained" ? (daisyDefault && !colorIntent ? ctx.theme.text : ctx.theme.onPrimary) : accent;
  }
  if (style.color !== undefined && !colorAttr && !classAccent) textColor = style.color;
  if (boolAttr(element, "selected")) {
    const tint = style.fill ?? ctx.theme.subtle;
    fill = backgroundTint(ctx.theme.primary, 0.12);
    border = style.border !== undefined ? style.border : { color: ctx.theme.primary, width: 1 };
    textColor = style.color ?? ctx.theme.primary;
    void tint;
  }
  if (boolAttr(element, "disabled")) textColor = style.color ?? textColor;
  const radius = style.radius ?? (kind === "fab" ? 999 : kind === "icon" ? 999 : ctx.theme.buttonRadius);
  const fontSize = style.fontSize ?? (kind === "icon" ? 14 : 14);
  const fontWeight = style.fontWeight ?? 600;
  const paddingX = style.pad[3] > 0 ? style.pad[3] : sizeAttr === "small" || classes.has("btn-sm") ? 12 : 16;
  const labelWidth = visibleLabel ? textWidthOf(visibleLabel, fontSize, fontWeight) : 0;
  const iconSize = kind === "icon" ? Math.min(24, height - 16) : 18;
  const natural =
    kind === "icon" || kind === "fab"
      ? height
      : Math.max(classes.has("btn") ? 48 : 0, labelWidth + paddingX * 2 + (icon && visibleLabel ? iconSize + 6 : 0), visibleLabel ? 64 : 0);
  const fullWidth = style.fullWidth;
  const width = fullWidth ? Number.POSITIVE_INFINITY : Math.min(natural || 24, ctx.screenWidth);
  return {
    kind,
    label: visibleLabel,
    icon,
    variant,
    fill,
    border,
    textColor,
    radius: Number.isFinite(radius) ? radius : ctx.theme.buttonRadius,
    height,
    fontSize,
    fontWeight,
    fullWidth,
    width,
    paddingX,
    style,
    component: "button",
  };
}

function firstChildIcon(element: JsxElement): string | null {
  for (const child of element.children) {
    if (child.kind !== "element") continue;
    const name = elementIconName(child);
    if (name) return name;
  }
  return null;
}

export function backgroundTint(color: string, amount: number): string {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (!hex) return color;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex[1].slice(offset, offset + 2), 16));
  const blended = channels.map((channel) => Math.round(channel + (255 - channel) * (1 - amount)));
  return `#${blended
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

export function renderButton(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const info = buttonMetrics(element, ctx);
  const w = Math.max(1, Math.round(info.fullWidth ? width : Math.min(width, info.width)));
  const h = Math.max(1, Math.round(info.height));
  const children: DesignNode[] = [];
  const iconSize = info.kind === "icon" ? Math.min(24, h - 16) : 18;
  const labelHeight = info.label
    ? textHeightOf(info.label, Math.max(10, w - info.paddingX * 2 - (info.icon ? iconSize + 6 : 0)), info.fontSize, info.fontWeight)
    : 0;
  if (info.label) {
    const left = info.icon ? info.paddingX + iconSize + 6 : info.paddingX;
    const labelWidth = Math.max(10, w - left - info.paddingX);
    const textNode = makeText(info.label, labelWidth, info.fontSize, info.fontWeight, info.textColor, info.icon ? "left" : "center");
    textNode.x = Math.round(left);
    textNode.y = Math.round((h - labelHeight) / 2);
    children.push(textNode);
  }
  if (info.icon && (info.kind !== "icon" || !info.label)) {
    const x = info.kind === "icon" ? Math.round((w - iconSize) / 2) : info.label ? info.paddingX : Math.round((w - iconSize) / 2);
    const y = Math.round((h - iconSize) / 2);
    children.push(iconNode(humanize(info.icon), info.icon, iconSize, info.textColor, x, y));
  }
  const name =
    info.label || stringAttrText(element, ctx, "aria-label", "title") || (info.icon ? humanize(info.icon) : info.kind === "icon" ? "Icon button" : "Button");
  const node = createNode("frame", {
    name,
    x: 0,
    y: 0,
    w,
    h,
    fill: info.fill,
    radius: info.radius,
    border: info.border,
    component: info.component,
    children,
  });
  if (info.style.opacity !== undefined) node.opacity = info.style.opacity;
  if (info.style.shadow !== undefined && info.style.shadow !== null) node.shadow = info.style.shadow;
  return node;
}
