// How wide an element would be on its own.

import { stringAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import { elementIconName } from "../icon-names.ts";
import type { JsxChild, JsxElement } from "../jsx/tree.ts";
import type { BoxStyle } from "../style/box-style.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { cleanInline, elementText, normalizeText, stringAttrText, textParts, valueToString } from "../texts.ts";
import { buttonMetrics, isButtonLike } from "./buttons.ts";
import { isTextTag, textInfoFor, textWidthOf } from "./text.ts";
import { toggleKindOf, toggleWidth } from "./toggles.ts";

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

/** Elements that take the room there is. */
const FILLING_TAGS = new Set([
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
  "Slider",
  "CardMedia",
  "img",
]);

const FIXED_WIDTHS: Record<string, number> = { CircularProgress: 28, ListItemAvatar: 40, ListItemIcon: 24 };

/** Width of a text with something fixed around it. */
const aroundText = (text: string | undefined, fontSize: number, fontWeight: number, around: number, empty = 0): number =>
  text ? textWidthOf(text, fontSize, fontWeight) + around : empty;

/** Null for an element that takes the room there is. */
export function naturalWidthOfElement(element: JsxElement, ctx: RenderContext, provided?: BoxStyle): number | null {
  const style = provided ?? boxStyleOf(element, ctx);
  const { tag } = element;
  const labelText = (): string => stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
  if (style.hidden) return 0;
  if (style.width !== undefined) return style.width;
  if (style.widthPercent !== undefined || style.fullWidth) return null;
  const control = tag === "label" ? labelControlDescendant(element) : null;
  if (control) {
    const kind = toggleKindOf(control);
    return kind && toggleWidth(kind) + aroundText(normalizeText(textParts(element.children, ctx)), 15, 400, 8);
  }
  if (isTextTag(tag)) {
    const info = textInfoFor(element, ctx);
    return info ? textWidthOf(info.value, info.fontSize, info.fontWeight) : 0;
  }
  if (tag === "Tab") return aroundText(labelText(), 14, 600, 32, 64);
  if (isButtonLike(element, style)) {
    const info = buttonMetrics(element, ctx);
    return info.fullWidth ? null : info.width;
  }
  if (elementIconName(element)) return 24;
  if (tag === "Chip" || style.classes.includes("badge")) return aroundText(labelText(), 13, 500, 24, 48);
  if (tag === "FormControlLabel") return 28 + aroundText(labelText(), 15, 400, 0);
  const toggle = toggleKindOf(element);
  if (toggle) return toggleWidth(toggle) + aroundText(stringAttrText(element, ctx, "label"), 15, 400, 8);
  if (tag === "Avatar") return style.height ?? 40;
  if (tag === "Skeleton") return stringAttr(element, "variant") === "circular" ? 40 : 80;
  if (tag === "Divider" || tag === "hr") return stringAttr(element, "orientation") === "vertical" ? 1 : null;
  if (Object.hasOwn(FIXED_WIDTHS, tag)) return FIXED_WIDTHS[tag];
  if (FILLING_TAGS.has(tag)) return null;
  const [only, ...others] = element.children;
  if (element.fragment) return only && others.length === 0 && only.kind !== "expr" ? naturalWidthOfChild(only, ctx) : null;
  const isRange = tag === "input" && (stringAttr(element, "type") === "range" || style.classes.includes("range"));
  return !isRange && !tag.includes(".") && style.classes.includes("avatar") ? 40 : null;
}

export function naturalWidthOfChild(child: JsxChild, ctx: RenderContext): number | null {
  if (child.kind === "element") return naturalWidthOfElement(child, ctx);
  if (child.kind === "expr" && child.value.kind === "jsx") return naturalWidthOfElement(child.value.node, ctx);
  const text = cleanInline((child.kind === "text" ? child.value : valueToString(child.value, ctx)) ?? "");
  return text ? textWidthOf(text, ctx.fontSize ?? 16, ctx.fontWeight ?? 400) : null;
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

/** Whether an element keeps its own width in a column. */
function isCompactElement(element: JsxElement, style: BoxStyle): boolean {
  if (COMPACT_TAGS.has(element.tag) || isButtonLike(element, style)) return true;
  if (["btn", "badge", "avatar"].some((name) => style.classes.includes(name))) return true;
  if (elementIconName(element) || toggleKindOf(element)) return true;
  const control = element.tag === "label" ? labelControlDescendant(element) : null;
  return control !== null && toggleKindOf(control) !== null;
}

export function columnWidthFor(child: JsxChild, innerWidth: number, ctx: RenderContext, align: BoxStyle["align"]): number {
  if (child.kind !== "element") return innerWidth;
  const style = boxStyleOf(child, ctx);
  if (style.hidden) return 0;
  if (style.widthPercent !== undefined) return Math.max(1, Math.min(innerWidth, (innerWidth * style.widthPercent) / 100));
  if (style.width !== undefined) return Math.max(1, Math.min(innerWidth, style.width));
  if (style.fullWidth) return innerWidth;
  if (align !== "stretch" && isCompactElement(child, style)) {
    const natural = naturalWidthOfElement(child, ctx, style);
    if (natural !== null) return Math.max(1, Math.min(innerWidth, natural));
  }
  return innerWidth;
}
