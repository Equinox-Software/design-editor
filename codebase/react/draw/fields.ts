// Form fields: inputs, text areas and selects.

import { createNode, type DesignNode } from "../../../src/core/design/model.ts";
import { attrPrimitive, boolAttr, stringAttr } from "../attributes.ts";
import type { RenderContext } from "../context.ts";
import type { JsxElement } from "../jsx/tree.ts";
import { faded } from "../style/box-style.ts";
import { boxStyleOf } from "../style/element-style.ts";
import { elementText, normalizeText, stringAttrText, textParts } from "../texts.ts";
import { iconNode, lineHeight, makeText } from "./text.ts";
import { renderToggleLabel, toggleKindOf } from "./toggles.ts";

type FieldKind = "input" | "textarea" | "select";

const INPUT_TAGS = new Set(["TextField", "OutlinedInput", "FilledInput", "Input", "InputBase", "input"]);
const SELECT_TAGS = new Set(["Select", "NativeSelect", "Autocomplete", "select"]);
/** What an input tag may be besides a field to type into. */
const OTHER_INPUTS = ["checkbox", "toggle", "radio", "range"];

export function fieldKindOf(element: JsxElement): FieldKind | null {
  const { tag } = element;
  const classes = stringAttr(element, "className", "class")?.split(/\s+/) ?? [];
  const type = stringAttr(element, "type");
  if (tag === "input" && (type === "checkbox" || type === "radio" || OTHER_INPUTS.some((name) => classes.includes(name)))) return null;
  if (tag === "textarea" || tag === "TextareaAutosize" || classes.includes("textarea") || boolAttr(element, "multiline")) return "textarea";
  if (SELECT_TAGS.has(tag) || classes.includes("select") || boolAttr(element, "select")) return "select";
  if (tag === "input" && type === "range") return null;
  if (/^(InputLabel|FormHelperText|FormLabel)$/.test(tag)) return null;
  return INPUT_TAGS.has(tag) || classes.includes("input") ? "input" : null;
}

/** The text of the chosen option of a select, or of its first one. */
function selectOptionText(element: JsxElement, ctx: RenderContext): string | undefined {
  const wanted = stringAttrText(element, ctx, "value", "defaultValue");
  const options = element.children.flatMap((child) => {
    if (child.kind !== "element" || !/^(?:MenuItem|option|Option)$/.test(child.tag)) return [];
    const text = elementText(child, ctx).trim();
    return text ? [{ value: stringAttr(child, "value"), text }] : [];
  });
  const chosen = wanted ? options.find((option) => option.value === wanted || option.text === wanted) : undefined;
  return (chosen ?? options[0])?.text;
}

interface FieldTexts {
  label?: string;
  placeholder?: string;
  value?: string;
}

function fieldTexts(element: JsxElement, kind: FieldKind, ctx: RenderContext): FieldTexts {
  let value = stringAttrText(element, ctx, "value", "defaultValue");
  if (value === undefined && kind === "select") value = selectOptionText(element, ctx) ?? elementText(element, ctx);
  if (value === undefined && kind === "textarea") value = elementText(element, ctx);
  if (value && stringAttr(element, "type") === "password") value = "•".repeat(Math.min(12, value.length));
  return {
    label: stringAttrText(element, ctx, "label", "aria-label", "ariaLabel"),
    placeholder: stringAttrText(element, ctx, "placeholder"),
    value,
  };
}

function fieldHeight(element: JsxElement, kind: FieldKind, ctx: RenderContext): number {
  const rows = attrPrimitive(element.attrs.rows);
  if (kind === "textarea") return typeof rows === "number" ? Math.max(80, rows * 22 + 24) : 96;
  if (stringAttr(element, "variant") === "standard") return 40;
  const isPlain = element.tag === "input" || stringAttr(element, "className", "class")?.split(/\s+/).includes("input");
  return isPlain && ctx.framework === "daisyui" ? 48 : ctx.theme.fieldHeight;
}

/** The layers of the texts in a field: a small label above the content, or the one text there is. */
function drawFieldTexts({ label, placeholder, value }: FieldTexts, place: { kind: FieldKind; w: number; h: number }, colors: FieldColors): DesignNode[] {
  const line = (text: string, y: number, color: string, fontSize = 16): DesignNode =>
    Object.assign(makeText(text, place.w, fontSize, 400, color, "left"), { x: 12, y });
  const middle = Math.round((place.h - lineHeight(16)) / 2);
  const first = place.kind === "textarea" ? 14 : middle;
  const content = value || placeholder;
  if (label && content) return [line(label, 8, colors.label, 12), line(content, 27, value ? colors.value : colors.muted)];
  if (value) {
    const node = line(value, 0, colors.value);
    return [Object.assign(node, { y: Math.round((place.h - node.h) / 2) })];
  }
  if (label) return [line(label, first, colors.emptyLabel)];
  if (placeholder) return [line(placeholder, first, colors.muted)];
  return place.kind === "select" ? [line("Select", middle, colors.muted)] : [];
}

interface FieldColors {
  value: string;
  muted: string;
  label: string;
  /** A label that stands where the value will be. */
  emptyLabel: string;
}

const ARROW = 24;
const FALLBACK_NAMES: Record<FieldKind, string> = { input: "Input", select: "Select", textarea: "Text area" };

export function renderField(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const kind = fieldKindOf(element);
  const style = boxStyleOf(element, ctx);
  if (kind === null || style.hidden) return null;
  const { theme } = ctx;
  const errorColor = boolAttr(element, "error") ? theme.error : undefined;
  const texts = fieldTexts(element, kind, ctx);
  const w = Math.max(1, Math.round(width));
  const h = Math.max(32, Math.round(style.height ?? fieldHeight(element, kind, ctx)));
  const ink = style.color ?? theme.text;
  const isOutlined = (stringAttr(element, "variant") ?? "outlined") === "outlined";
  const colors = { value: ink, muted: theme.muted, label: errorColor ?? theme.muted, emptyLabel: isOutlined ? theme.muted : ink };
  const children = drawFieldTexts(texts, { kind, w: Math.max(10, w - 24 - (kind === "select" ? ARROW + 4 : 0)), h }, colors);
  if (kind === "select") children.push(iconNode("Open", "ArrowDropDown", ARROW, colors.label, w - ARROW - 8, Math.round((h - ARROW) / 2)));
  const name = texts.label || texts.placeholder || FALLBACK_NAMES[kind];
  const field = createNode("frame", {
    name,
    x: 0,
    y: 0,
    w,
    h,
    fill: style.fill ?? theme.surface,
    radius: style.radius ?? theme.fieldRadius,
    border: style.border === undefined ? { color: errorColor ?? theme.border, width: 1 } : style.border,
    component: kind,
    children,
  });
  faded(field, style);
  const helper = stringAttrText(element, ctx, "helperText");
  if (!helper) return field;
  const hint = Object.assign(makeText(helper, w, 12, 400, colors.label, "left", "Helper text"), { x: 4, y: h + 4 });
  return faded(createNode("frame", { name, x: 0, y: 0, w, h: h + 4 + hint.h, fill: "none", radius: 0, children: [field, hint] }), style);
}

/** A label element around a control: beside a checkbox and the like, above a field. */
export function renderLabelWrapper(element: JsxElement, control: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const text = normalizeText(textParts(element.children, ctx));
  const toggle = toggleKindOf(control);
  if (toggle) return renderToggleLabel(toggle, control, text, style, width, ctx);
  const field = renderField(control, width, ctx);
  if (!text) return field;
  const label = makeText(text, width, 14, 500, style.color ?? ctx.theme.text, "left");
  if (!field) return label;
  field.y = label.h + 4;
  const node = createNode("frame", {
    name: text.slice(0, 40),
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(width)),
    h: field.y + field.h,
    fill: style.fill ?? "none",
    radius: style.radius ?? 0,
    border: style.border ?? null,
    children: [label, field],
  });
  return faded(node, style);
}
