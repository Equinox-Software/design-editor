// How wide an element would be on its own.

import type { DesignNode } from "../../src/core/design/model.ts";
import type { JsxChild, JsxElement } from "./jsx-tree.ts";
import { buttonMetrics, elementIconName, hasButtonClass } from "./buttons.ts";
import { cleanInline, elementText, normalizeText, type RenderContext, stringAttr, stringAttrText, textParts, valueToString } from "./context.ts";
import { toggleKindOf } from "./fields.ts";
import { type BoxStyle, boxStyleOf } from "./style.ts";
import { isTextTag, textInfoFor, textWidthOf } from "./text.ts";

// ------------------------------------------------------------ layout

export interface LayoutResult {
  children: DesignNode[];
  height: number;
  width: number;
}

export function isWhitespaceChild(child: JsxChild): boolean {
  if (child.kind === "text") return cleanInline(child.value) === "";
  if (child.kind === "expr") {
    if (child.value.kind === "jsx") return false;
    if (child.value.kind === "raw") return !child.value.text.trim();
    const text = valueToString(child.value, { values: {}, messages: {} }, true);
    return !text?.trim();
  }
  return false;
}

function isButtonLike(element: JsxElement, style: BoxStyle): boolean {
  if (["Button", "LoadingButton", "IconButton", "Fab", "ToggleButton"].includes(element.tag)) return true;
  if (element.tag === "button") return true;
  if (hasButtonClass(style) && ["a", "div", "span", "label"].includes(element.tag)) return true;
  return false;
}

export function labelControlDescendant(element: JsxElement): JsxElement | null {
  for (const child of element.children) {
    if (child.kind !== "element") continue;
    if (["input", "textarea", "select", "TextField", "Select", "Autocomplete", "Checkbox", "Switch", "Radio", "Slider"].includes(child.tag)) return child;
    const style = stringAttr(child, "className", "class") ?? "";
    if (/\b(input|select|textarea|checkbox|toggle|radio|range)\b/.test(style)) return child;
    const nested = labelControlDescendant(child);
    if (nested) return nested;
  }
  return null;
}

export function naturalWidthOfElement(element: JsxElement, ctx: RenderContext, provided?: BoxStyle): number | null {
  const style = provided ?? boxStyleOf(element, ctx);
  if (style.hidden) return 0;
  if (style.width !== undefined) return style.width;
  if (style.widthPercent !== undefined || style.fullWidth) return null;
  const tag = element.tag;
  if (tag === "label") {
    const control = labelControlDescendant(element);
    if (control) {
      const kind = toggleKindOf(control);
      if (!kind) return null;
      const text = normalizeText(textParts(element.children, ctx));
      const controlWidth = kind === "switch" ? 40 : 20;
      return controlWidth + (text ? 8 + textWidthOf(text, 15, 400) : 0);
    }
  }
  if (isTextTag(tag)) {
    const info = textInfoFor(element, ctx);
    return info ? textWidthOf(info.value, info.fontSize, info.fontWeight) : 0;
  }
  if (tag === "Tab") {
    const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
    return label ? textWidthOf(label, 14, 600) + 32 : 64;
  }
  if (isButtonLike(element, style)) {
    const info = buttonMetrics(element, ctx);
    return info.fullWidth ? null : info.width;
  }
  const icon = elementIconName(element);
  if (icon) return 24;
  if (tag === "Chip" || style.classes.includes("badge")) {
    const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
    return (label ? textWidthOf(label, 13, 500) : 24) + 24;
  }
  if (tag === "FormControlLabel") {
    const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
    return 28 + (label ? textWidthOf(label, 15, 400) : 0);
  }
  const toggleKind = toggleKindOf(element);
  if (toggleKind) {
    const controlWidth = toggleKind === "switch" ? 40 : 20;
    const label = stringAttrText(element, ctx, "label");
    return controlWidth + (label ? 8 + textWidthOf(label, 15, 400) : 0);
  }
  if (tag === "Avatar") return style.height ?? 40;
  if (tag === "CircularProgress") return 28;
  if (tag === "Skeleton") return stringAttr(element, "variant") === "circular" ? 40 : 80;
  if (tag === "Divider" || tag === "hr") return stringAttr(element, "orientation") === "vertical" ? 1 : null;
  if (tag === "Slider" || (tag === "input" && (stringAttr(element, "type") === "range" || style.classes.includes("range")))) return null;
  if (tag === "ListItemIcon" || tag === "ListItemAvatar") return tag === "ListItemAvatar" ? 40 : 24;
  if (tag === "CardMedia" || tag === "img") return null;
  if (
    [
      "form",
      "section",
      "main",
      "header",
      "footer",
      "nav",
      "article",
      "aside",
      "ul",
      "ol",
      "fieldset",
      "FormControl",
      "FormGroup",
      "RadioGroup",
      "TextField",
      "Select",
      "Autocomplete",
    ].includes(tag)
  )
    return null;
  if (element.fragment) {
    if (element.children.length === 1) {
      const only = element.children[0];
      if (only.kind === "element") return naturalWidthOfElement(only, ctx);
      if (only.kind === "text") return textWidthOf(cleanInline(only.value), ctx.fontSize ?? 16, ctx.fontWeight ?? 400);
    }
    return null;
  }
  if (/^[A-Za-z]/.test(tag) && !isTextTag(tag) && !tag.includes(".")) {
    if (style.classes.some((token) => token === "avatar")) return 40;
  }
  return null;
}

export function naturalWidthOfChild(child: JsxChild, ctx: RenderContext): number | null {
  if (child.kind === "text") {
    const text = cleanInline(child.value);
    if (!text) return null;
    return textWidthOf(text, ctx.fontSize ?? 16, ctx.fontWeight ?? 400);
  }
  if (child.kind === "expr") {
    if (child.value.kind === "jsx") return naturalWidthOfElement(child.value.node, ctx);
    const text = valueToString(child.value, ctx, true);
    if (text === undefined) return null;
    const cleaned = cleanInline(text);
    if (!cleaned) return null;
    return textWidthOf(cleaned, ctx.fontSize ?? 16, ctx.fontWeight ?? 400);
  }
  return naturalWidthOfElement(child, ctx);
}

const COMPACT_TAGS = new Set([
  "Button",
  "LoadingButton",
  "IconButton",
  "Fab",
  "ToggleButton",
  "Chip",
  "Avatar",
  "Checkbox",
  "Switch",
  "Radio",
  "FormControlLabel",
  "Tab",
  "ListItemIcon",
  "ListItemAvatar",
  "CircularProgress",
]);

function isCompactElement(element: JsxElement, ctx: RenderContext, style: BoxStyle): boolean {
  if (style.fullWidth || style.width !== undefined || style.widthPercent !== undefined) return false;
  if (COMPACT_TAGS.has(element.tag)) return true;
  if (isButtonLike(element, style)) return true;
  if (style.classes.includes("btn") || style.classes.includes("badge") || style.classes.includes("avatar")) return true;
  const icon = elementIconName(element);
  if (icon) return true;
  if (toggleKindOf(element)) return true;
  if (element.tag === "label" && labelControlDescendant(element)) {
    const control = labelControlDescendant(element)!;
    return Boolean(toggleKindOf(control));
  }
  return false;
}

export function columnWidthFor(child: JsxChild, innerWidth: number, ctx: RenderContext, align: BoxStyle["align"]): number {
  if (child.kind !== "element") return innerWidth;
  const style = boxStyleOf(child, ctx);
  if (style.hidden) return 0;
  if (style.widthPercent !== undefined) return Math.max(1, Math.min(innerWidth, (innerWidth * style.widthPercent) / 100));
  if (style.width !== undefined) return Math.max(1, Math.min(innerWidth, style.width));
  if (style.fullWidth) return innerWidth;
  if (align !== "stretch" && isCompactElement(child, ctx, style)) {
    const natural = naturalWidthOfElement(child, ctx, style);
    if (natural !== null) return Math.max(1, Math.min(innerWidth, natural));
  }
  return innerWidth;
}
