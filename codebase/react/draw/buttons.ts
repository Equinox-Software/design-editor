// Buttons of all component libraries.

import { type Border, createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { humanize } from "../../../src/core/jsonforms/schema.ts";
import { boolAttr, stringAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import { elementIconName } from "../icon-names.ts";
import type { JsxElement } from "../jsx/tree.ts";
import { type BoxStyle, faded } from "../style/box-style.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { elementText, stringAttrText } from "../texts.ts";
import { resolveThemeColor } from "../theme.ts";
import { iconNode, makeText, textHeightOf, textWidthOf } from "./text.ts";
import { backgroundTint, classColorIntent } from "./tint.ts";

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

function firstChildIcon(element: JsxElement): string | null {
  for (const child of element.children) {
    if (child.kind !== "element") continue;
    const name = elementIconName(child);
    if (name) return name;
  }
  return null;
}

export function hasButtonClass(style: Pick<BoxStyle, "classes">): boolean {
  return style.classes.includes("btn") || style.classes.some((token) => token.startsWith("btn-"));
}

const BUTTON_TAGS = new Set(["button", "Button", "LoadingButton", "IconButton", "Fab", "ToggleButton"]);

export const isButtonLike = (element: JsxElement, style: Pick<BoxStyle, "classes">): boolean =>
  BUTTON_TAGS.has(element.tag) || (hasButtonClass(style) && ["a", "div", "span", "label"].includes(element.tag));

type ButtonKind = "button" | "icon" | "fab";
type ButtonVariant = "contained" | "outlined" | "text";

interface ButtonColors {
  fill: string;
  border: Border | null;
  textColor: string;
}

interface ButtonInfo extends ButtonColors {
  kind: ButtonKind;
  label: string;
  icon: string | null;
  radius: number;
  height: number;
  fontSize: number;
  fontWeight: number;
  fullWidth: boolean;
  width: number;
  paddingX: number;
  style: BoxStyle;
}

/** Icons beside a label. */
const ICON_SIZE = 18;

function variantOf(element: JsxElement, kind: ButtonKind, { classes }: BoxStyle, ctx: RenderContext): ButtonVariant {
  const named = stringAttr(element, "variant");
  if (classes.includes("btn-ghost") || classes.includes("btn-link")) return "text";
  if (classes.some((token) => /^btn-outline(-|$)/.test(token))) return "outlined";
  if (named === "contained" || named === "outlined" || named === "text") return named;
  if (kind === "icon") return "text";
  return ctx.framework === "mui" && !classes.includes("btn") ? "text" : "contained";
}

function buttonColors(element: JsxElement, kind: ButtonKind, style: BoxStyle, ctx: RenderContext): ButtonColors {
  const { theme } = ctx;
  const named = stringAttr(element, "color");
  const classColor = classColorIntent(style, ctx);
  const isColored =
    Boolean(named || classColor) || style.classes.some((token) => /^btn-(primary|secondary|accent|neutral|error|warning|success|info)$/.test(token));
  const accent = resolveThemeColor(named, ctx) ?? classColor ?? theme.primary;
  const byVariant: Record<ButtonVariant, ButtonColors> = {
    contained:
      ctx.framework === "daisyui" && style.classes.includes("btn") && !isColored
        ? { fill: theme.subtle, border: { color: theme.border, width: 1 }, textColor: theme.text }
        : { fill: accent, border: null, textColor: theme.onPrimary },
    outlined: { fill: theme.surface, border: { color: accent, width: 1 }, textColor: accent },
    text: { fill: "none", border: null, textColor: kind === "icon" && !isColored ? (ctx.color ?? theme.text) : accent },
  };
  const { fill, border, textColor } = byVariant[variantOf(element, kind, style, ctx)];
  const ownBorder = style.border;
  if (boolAttr(element, "selected"))
    return {
      fill: backgroundTint(theme.primary, 0.12),
      border: ownBorder === undefined ? { color: theme.primary, width: 1 } : ownBorder,
      textColor: style.color ?? theme.primary,
    };
  // The color attribute also reaches the style, where it is no text color.
  const isTextColor = style.color !== accent || (!named && !classColor) || boolAttr(element, "disabled");
  return {
    fill: style.fill ?? fill,
    border: ownBorder === undefined ? border : ownBorder,
    textColor: style.color !== undefined && isTextColor ? style.color : textColor,
  };
}

function buttonHeight(kind: ButtonKind, size: "small" | "large" | null, ctx: RenderContext): number {
  if (kind === "fab") return 48;
  if (size === "small") return 32;
  if (size === "large") return 48;
  return kind === "icon" ? 40 : ctx.theme.buttonHeight;
}

export function buttonMetrics(element: JsxElement, ctx: RenderContext): ButtonInfo {
  const kind: ButtonKind = element.tag === "IconButton" ? "icon" : element.tag === "Fab" ? "fab" : "button";
  const style = boxStyleOf(element, ctx, { dir: "row", gap: 0, align: "center", justify: "center" });
  const text = elementText(element, ctx).trim() || (element.tag === "input" ? (stringAttrText(element, ctx, "value") ?? "") : "");
  const label = kind === "icon" ? "" : text;
  const icon = attrIconName(element, "startIcon", "endIcon") ?? firstChildIcon(element);

  const named = stringAttr(element, "size");
  const isSmall = named === "small" || (kind === "button" && style.classes.includes("btn-sm"));
  const isLarge = named === "large" || (kind === "button" && style.classes.includes("btn-lg"));
  const height = style.height ?? buttonHeight(kind, isSmall ? "small" : isLarge ? "large" : null, ctx);
  const fontSize = style.fontSize ?? 14;
  const fontWeight = style.fontWeight ?? 600;
  const paddingX = style.pad[3] > 0 ? style.pad[3] : named === "small" || style.classes.includes("btn-sm") ? 12 : 16;

  const labelWidth = label ? textWidthOf(label, fontSize, fontWeight) : 0;
  const withIcon = icon && label ? ICON_SIZE + 6 : 0;
  const least = Math.max(style.classes.includes("btn") ? 48 : 0, label ? 64 : 0);
  const natural = kind === "button" ? Math.max(least, labelWidth + paddingX * 2 + withIcon) : height;
  return {
    kind,
    label,
    icon,
    ...buttonColors(element, kind, style, ctx),
    radius: style.radius ?? (kind === "button" ? ctx.theme.buttonRadius : 999),
    height,
    fontSize,
    fontWeight,
    fullWidth: style.fullWidth,
    width: style.fullWidth ? Number.POSITIVE_INFINITY : Math.min(natural || 24, ctx.screenWidth),
    paddingX,
    style,
  };
}

export function renderButton(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const info = buttonMetrics(element, ctx);
  const w = Math.max(1, Math.round(info.fullWidth ? width : Math.min(width, info.width)));
  const h = Math.max(1, Math.round(info.height));
  const children: DesignNode[] = [];
  const iconSize = info.kind === "icon" ? Math.min(24, h - 16) : ICON_SIZE;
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
    component: "button",
    children,
  });
  if (info.style.shadow) node.shadow = info.style.shadow;
  return faded(node, info.style);
}
