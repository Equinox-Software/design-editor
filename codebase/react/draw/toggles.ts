// Checkboxes, switches, radio buttons and sliders.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { humanize } from "../../../src/core/jsonforms/schema.ts";
import { attrPrimitive, boolAttr, stringAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import type { JsxElement } from "../jsx/tree.ts";
import { type BoxStyle, faded } from "../style/box-style.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { elementText, stringAttrText } from "../texts.ts";
import { iconNode, makeText } from "./text.ts";

export type ToggleKind = "checkbox" | "switch" | "radio";

const TOGGLE_TAGS: Record<string, ToggleKind> = { Checkbox: "checkbox", Switch: "switch", Radio: "radio" };

export function toggleKindOf(element: JsxElement): ToggleKind | null {
  const { tag } = element;
  if (Object.hasOwn(TOGGLE_TAGS, tag)) return TOGGLE_TAGS[tag];
  if (tag !== "input" && tag !== "label" && tag !== "span") return null;
  const classes = stringAttr(element, "className", "class")?.split(/\s+/) ?? [];
  const type = tag === "input" ? stringAttr(element, "type") : undefined;
  if (classes.includes("toggle") || (type === "checkbox" && classes.includes("switch"))) return "switch";
  if (type === "checkbox" || classes.includes("checkbox")) return "checkbox";
  return type === "radio" || classes.includes("radio") ? "radio" : null;
}

const isChecked = (element: JsxElement): boolean => boolAttr(element, "checked") || boolAttr(element, "defaultChecked");

export const toggleWidth = (kind: ToggleKind): number => (kind === "switch" ? 40 : 20);

function drawSwitch(isOn: boolean, { theme }: RenderContext): DesignNode {
  const border = { color: theme.border, width: 1 };
  const thumb = createNode("ellipse", { name: "Thumb", x: isOn ? 20 : 2, y: 2, w: 18, h: 18, fill: "#FFFFFF", radius: 0, border });
  return createNode("frame", { name: "Switch", x: 0, y: 0, w: 40, h: 22, fill: isOn ? theme.primary : theme.border, radius: 999, children: [thumb] });
}

function drawRadio(isOn: boolean, { theme }: RenderContext): DesignNode {
  const dot = createNode("ellipse", { name: "Dot", x: 4, y: 4, w: 8, h: 8, fill: theme.primary, radius: 0 });
  const border = { color: isOn ? theme.primary : theme.border, width: 2 };
  return createNode("frame", { name: "Radio", x: 0, y: 0, w: 20, h: 20, fill: theme.surface, radius: 999, border, children: isOn ? [dot] : [] });
}

function drawCheckbox(isOn: boolean, { theme }: RenderContext): DesignNode {
  const mark = isOn ? [iconNode("Checked", "Check", 14, theme.onPrimary, 3, 3)] : [];
  const border = { color: isOn ? theme.primary : theme.border, width: 2 };
  return createNode("frame", { name: "Checkbox", x: 0, y: 0, w: 20, h: 20, fill: isOn ? theme.primary : theme.surface, radius: 2, border, children: mark });
}

const CONTROLS: Record<ToggleKind, (isOn: boolean, ctx: RenderContext) => DesignNode> = { switch: drawSwitch, radio: drawRadio, checkbox: drawCheckbox };

interface ToggleRow {
  kind: ToggleKind;
  isOn: boolean;
  label: string;
  /** Name of the layer when there is no label. */
  name: string;
  color: string;
}

/** A control with its label beside it. */
function drawToggleRow({ kind, isOn, label, name, color }: ToggleRow, width: number, ctx: RenderContext): DesignNode {
  const control = CONTROLS[kind](isOn, ctx);
  const text = label ? makeText(label, Math.max(10, width - control.w - 8), 15, 400, color, "left") : null;
  const height = Math.max(control.h, text?.h ?? 0);
  const contentWidth = control.w + (text ? 8 + text.w : 0);
  control.y = Math.round((height - control.h) / 2);
  if (text) Object.assign(text, { x: control.w + 8, y: Math.round((height - text.h) / 2) });
  return createNode("frame", {
    name: label || name,
    x: 0,
    y: 0,
    w: Math.min(width, contentWidth),
    h: height,
    fill: "none",
    radius: 0,
    component: kind,
    children: text ? [control, text] : [control],
  });
}

export function renderToggleElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const kind = toggleKindOf(element);
  const style = boxStyleOf(element, ctx);
  if (!kind || style.hidden) return null;
  const isOn = isChecked(element);
  const label = stringAttrText(element, ctx, "label", "aria-label", "ariaLabel");
  if (!label) return faded({ ...CONTROLS[kind](isOn, ctx), component: kind }, style);
  const row = { kind, isOn, label, name: "", color: style.color ?? ctx.color ?? ctx.theme.text };
  return faded(drawToggleRow(row, Math.max(1, Math.round(width)), ctx), style);
}

/** The control of a FormControlLabel, which may be wrapped once more. */
function toggleInside(element: JsxElement): { kind: ToggleKind; isOn: boolean } {
  const { control } = element.attrs;
  if (control?.kind !== "jsx") return { kind: "checkbox", isOn: boolAttr(element, "checked") };
  const { node } = control;
  const isOn = isChecked(node);
  const inner = Object.hasOwn(TOGGLE_TAGS, node.tag)
    ? undefined
    : node.children.find((child): child is JsxElement => child.kind === "element" && toggleKindOf(child) !== null);
  return inner ? { kind: toggleKindOf(inner)!, isOn: isOn || isChecked(inner) } : { kind: toggleKindOf(node) ?? "checkbox", isOn };
}

export function renderFormControlLabel(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx).trim();
  const toggle = toggleInside(element);
  const row = { ...toggle, label, name: humanize(toggle.kind), color: ctx.color ?? ctx.theme.text };
  return faded(drawToggleRow(row, width, ctx), boxStyleOf(element, ctx));
}

/** A label element around a control. */
export function renderToggleLabel(kind: ToggleKind, control: JsxElement, text: string, style: BoxStyle, width: number, ctx: RenderContext): DesignNode {
  const row = { kind, isOn: isChecked(control), label: text, name: humanize(kind), color: style.color ?? ctx.color ?? ctx.theme.text };
  return faded(drawToggleRow(row, width, ctx), style);
}

export function renderSlider(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const w = Math.max(40, Math.round(width));
  const value = attrPrimitive(element.attrs.value) ?? attrPrimitive(element.attrs.defaultValue);
  const percent = typeof value === "number" ? Math.max(0, Math.min(100, value)) : 50;
  const reach = Math.round((w * percent) / 100);
  const fill = style.color ?? ctx.theme.primary;
  const track = createNode("frame", {
    name: "Track",
    x: 0,
    y: 0,
    w,
    h: 4,
    fill: ctx.theme.subtle,
    radius: 2,
    children: [
      createNode("rect", { name: "Fill", x: 0, y: 0, w: Math.max(1, reach), h: 4, fill, radius: 2 }),
      createNode("ellipse", { name: "Knob", x: Math.max(0, reach - 8), y: -6, w: 16, h: 16, fill, radius: 0 }),
    ],
  });
  const label = stringAttrText(element, ctx, "label", "aria-label");
  const text = label ? makeText(label, w, 14, 400, ctx.theme.text, "left") : null;
  if (text) track.y = text.h + 8;
  const children = text ? [text, track] : [track];
  const node = createNode("frame", { name: label || "Slider", x: 0, y: 0, w, h: track.y + 16, fill: "none", radius: 0, component: "slider", children });
  return faded(node, style);
}
