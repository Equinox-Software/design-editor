// Turns `sx`, inline styles, props and classes of an element into one box style.

import { attrPrimitive, boolAttr, primitiveRaw } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import { readObjectExpression } from "../jsx/objects.ts";
import type { JsxElement } from "../jsx/tree.ts";
import { stringAttrText } from "../texts.ts";
import { type BoxStyle, emptyStyle } from "./box-style.ts";
import { directionValue, pixels } from "./css-values.ts";
import { applyProperty } from "./properties.ts";
import { applyClass } from "./utility-classes.ts";

/** MUI measures spacing in steps of so many pixels. */
const SPACING = 8;

/** Properties that MUI also takes as attributes of the element. */
const SYSTEM_PROPS = [
  "display",
  "flexDirection",
  "flexWrap",
  "gap",
  "columnGap",
  "rowGap",
  "p",
  "px",
  "py",
  "pt",
  "pb",
  "pl",
  "pr",
  "bgcolor",
  "color",
  "borderRadius",
  "fontSize",
  "fontWeight",
  "textAlign",
  "width",
  "height",
  "flex",
  "flexGrow",
  "alignItems",
  "justifyContent",
  "gridTemplateColumns",
  "opacity",
  "border",
  "boxShadow",
];

export function classListOf(element: JsxElement, ctx: RenderContext): string[] {
  const text = stringAttrText(element, ctx, "className", "class");
  return text ? text.split(/\s+/).filter(Boolean) : [];
}

/** Applies the entries of an attribute that holds an object, such as sx or style. */
function applyObject(style: BoxStyle, element: JsxElement, name: string, use: { ctx: RenderContext; spacing?: number }): void {
  const value = element.attrs[name];
  const entries = value?.kind === "raw" ? readObjectExpression(value.text) : null;
  for (const [key, raw] of Object.entries(entries ?? {})) applyProperty(style, key, primitiveRaw(raw), use);
}

/** Later ways win over earlier ones: `base`, props, classes, sx and the inline style. */
export function boxStyleOf(element: JsxElement, ctx: RenderContext, base: Partial<BoxStyle> = {}): BoxStyle {
  const classes = classListOf(element, ctx);
  const style: BoxStyle = { ...emptyStyle(), ...base, pad: base.pad ? [...base.pad] : [0, 0, 0, 0], classes };
  for (const name of SYSTEM_PROPS) applyProperty(style, name, attrPrimitive(element.attrs[name]), { ctx, spacing: SPACING });
  if (boolAttr(element, "fullWidth")) style.fullWidth = true;
  if (boolAttr(element, "hidden")) style.hidden = true;
  for (const token of classes) applyClass(style, token, ctx);
  applyObject(style, element, "sx", { ctx, spacing: SPACING });
  applyObject(style, element, "style", { ctx });
  if (boolAttr(element, "disabled")) style.opacity = Math.min(style.opacity ?? 1, 0.5);
  if (element.tag === "Stack") applyStack(style, element);
  if (element.tag === "Grid") applyGrid(style, element);
  return style;
}

function applyStack(style: BoxStyle, element: JsxElement): void {
  style.gap ??= pixels(attrPrimitive(element.attrs.spacing), { spacing: SPACING });
  style.dir ??= directionValue(attrPrimitive(element.attrs.direction));
}

function applyGrid(style: BoxStyle, element: JsxElement): void {
  if (!boolAttr(element, "container")) {
    style.flex ??= 1;
    return;
  }
  const columns = attrPrimitive(element.attrs.columns);
  Object.assign(style, { grid: true, dir: "column", wrap: true });
  style.gap ??= pixels(attrPrimitive(element.attrs.spacing), { spacing: SPACING });
  style.columns ??= typeof columns === "number" && columns > 0 ? columns : 12;
}
