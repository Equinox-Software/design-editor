// Small elements without children: chips, avatars, images, progress and dividers.

import { createNode, type DesignNode } from "../../src/core/design/model.ts";
import type { JsxElement } from "./jsx-tree.ts";
import { backgroundTint, classColorIntent } from "./buttons.ts";
import { attrPrimitive, elementText, type RenderContext, stringAttr, stringAttrText } from "./context.ts";
import { boxStyleOf } from "./style.ts";
import { iconNode, makeText, textWidthOf } from "./text.ts";
import { resolveThemeColor } from "./theme.ts";

export function renderChip(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx).trim();
  const textWidth = label ? textWidthOf(label, 13, 500) : 24;
  const w = style.fullWidth ? width : Math.min(width, Math.max(28, textWidth + 24));
  const colorAttr = stringAttr(element, "color");
  const accent = resolveThemeColor(colorAttr, ctx) ?? classColorIntent(style, ctx) ?? ctx.theme.primary;
  const filled = colorAttr !== undefined || classColorIntent(style, ctx) !== undefined || style.fill !== undefined;
  const fill = style.fill ?? (filled ? backgroundTint(accent, 0.14) : ctx.theme.subtle);
  const textColor = style.color ?? (filled ? accent : ctx.theme.text);
  const children = label ? [makeText(label, Math.max(10, w - 20), 13, 500, textColor, "left")] : [];
  if (children[0]) {
    children[0].x = 10;
    children[0].y = Math.round((24 - children[0].h) / 2);
  }
  const node = createNode("frame", {
    name: label || "Chip",
    x: 0,
    y: 0,
    w,
    h: style.height ?? 24,
    fill,
    radius: style.radius ?? 999,
    border: style.border ?? null,
    component: "chip",
    children,
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

export function renderAvatar(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const size = Math.max(20, Math.round(style.height ?? style.width ?? 40));
  const w = Math.min(width, size);
  const text = elementText(element, ctx).trim();
  const src = stringAttrText(element, ctx, "src");
  const stored = src && ctx.imageResolver ? ctx.imageResolver(src) : null;
  if (stored) {
    const node = createNode("rect", { name: "Avatar", x: 0, y: 0, w: Math.min(w, size), h: size, fill: "none", radius: 999, image: stored });
    if (style.opacity !== undefined) node.opacity = style.opacity;
    return node;
  }
  if (text) {
    const label = makeText(text.slice(0, 2).toUpperCase() || "?", w, 14, 600, ctx.theme.surface, "center", "Avatar");
    label.x = 0;
    label.y = Math.round((size - label.h) / 2);
    return createNode("frame", {
      name: "Avatar",
      x: 0,
      y: 0,
      w,
      h: size,
      fill: style.fill ?? ctx.theme.muted,
      radius: 999,
      border: style.border ?? null,
      component: "avatar",
      children: [label],
    });
  }
  const icon = iconNode("Avatar", "Person", Math.round(size * 0.55), ctx.theme.muted, Math.round((w - size * 0.55) / 2), Math.round((size - size * 0.55) / 2));
  const node = createNode("frame", {
    name: "Avatar",
    x: 0,
    y: 0,
    w,
    h: size,
    fill: style.fill ?? ctx.theme.subtle,
    radius: 999,
    border: style.border ?? null,
    component: "avatar",
    children: [icon],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

export function renderImage(element: JsxElement, width: number, ctx: RenderContext, defaultHeight?: number): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const alt = stringAttrText(element, ctx, "alt", "title", "aria-label") ?? "Image";
  const src = stringAttrText(element, ctx, "src", "image");
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(style.height ?? defaultHeight ?? Math.min(240, Math.max(80, w * 0.56))));
  const stored = src && ctx.imageResolver ? ctx.imageResolver(src) : null;
  if (stored) {
    const node = createNode("rect", { name: alt, x: 0, y: 0, w, h, fill: "none", radius: style.radius ?? 4, image: stored });
    if (style.opacity !== undefined) node.opacity = style.opacity;
    return node;
  }
  const iconSize = Math.min(40, Math.max(16, Math.min(w, h) * 0.35));
  const icon = iconNode("Image", "Image", Math.round(iconSize), "#A9B3BD", Math.round((w - iconSize) / 2), Math.round((h - iconSize) / 2));
  const node = createNode("frame", {
    name: alt,
    x: 0,
    y: 0,
    w,
    h,
    fill: style.fill ?? ctx.theme.subtle,
    radius: style.radius ?? 4,
    border: style.border ?? null,
    children: h >= 32 && w >= 32 ? [icon] : [],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

export function renderProgress(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const w = Math.max(20, Math.round(width));
  const value = attrPrimitive(element.attrs.value);
  const percent = typeof value === "number" ? Math.max(0, Math.min(100, value)) : 60;
  const fill = style.color ?? ctx.theme.primary;
  const node = createNode("frame", {
    name: "Progress",
    x: 0,
    y: 0,
    w,
    h: style.height ?? 6,
    fill: style.fill ?? ctx.theme.subtle,
    radius: 3,
    component: "progress",
    children: [createNode("rect", { name: "Value", x: 0, y: 0, w: Math.max(2, Math.round((w * percent) / 100)), h: style.height ?? 6, fill, radius: 3 })],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

export function renderSpinner(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const size = Math.min(Math.max(20, style.height ?? 28), width, 64);
  const node = createNode("frame", {
    name: "Loading",
    x: 0,
    y: 0,
    w: size,
    h: size,
    fill: "none",
    radius: 0,
    component: "spinner",
    children: [
      createNode("ellipse", {
        name: "Spinner",
        x: 2,
        y: 2,
        w: size - 4,
        h: size - 4,
        fill: "none",
        radius: 0,
        border: { color: style.color ?? ctx.theme.primary, width: 3 },
      }),
    ],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

export function renderSkeleton(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const variant = stringAttr(element, "variant");
  const circular = variant === "circular";
  const w = circular ? Math.min(width, 40) : style.width !== undefined ? Math.min(width, style.width) : width;
  const h = style.height ?? (circular ? 40 : variant === "text" ? 16 : 48);
  const node = createNode(circular ? "ellipse" : "rect", {
    name: "Skeleton",
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(w)),
    h: Math.round(h),
    fill: style.fill ?? ctx.theme.subtle,
    radius: circular ? 0 : 4,
    component: "skeleton",
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

export function renderDivider(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const vertical = stringAttr(element, "orientation") === "vertical";
  const color = style.border?.color ?? style.fill ?? ctx.theme.border;
  if (vertical)
    return createNode("rect", {
      name: "Divider",
      x: 0,
      y: 0,
      w: style.border?.width ?? 1,
      h: Math.max(8, style.height ?? 24),
      fill: color === "none" ? ctx.theme.border : color,
      radius: 0,
      component: "divider",
    });
  return createNode("rect", {
    name: "Divider",
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(width)),
    h: style.border?.width ?? 1,
    fill: color === "none" ? ctx.theme.border : color,
    radius: 0,
    component: "divider",
  });
}
