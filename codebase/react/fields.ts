// Form fields: inputs, selects, checkboxes, switches and sliders.

import { createNode, type DesignNode } from "../../src/core/design/model.ts";
import type { JsxElement } from "./jsx-tree.ts";
import { attrPrimitive, boolAttr, elementText, type RenderContext, stringAttr, stringAttrText } from "./context.ts";
import { boxStyleOf } from "./style.ts";
import { iconNode, lineHeight, makeText } from "./text.ts";

// ------------------------------------------------------------ fields

type FieldKind = "input" | "textarea" | "select";

const FIELD_TAGS = new Set([
  "TextField",
  "OutlinedInput",
  "FilledInput",
  "Input",
  "InputBase",
  "TextareaAutosize",
  "Select",
  "NativeSelect",
  "Autocomplete",
  "input",
  "textarea",
  "select",
  "InputLabel",
  "FormHelperText",
  "FormLabel",
]);

export function fieldKindOf(element: JsxElement): FieldKind | null {
  const tag = element.tag;
  const classes = stringAttr(element, "className", "class")?.split(/\s+/).filter(Boolean) ?? [];
  const type = stringAttr(element, "type");
  if (primaryIsCheckbox(element, type, classes)) return null;
  if (tag === "textarea" || tag === "TextareaAutosize" || classes.includes("textarea") || boolAttr(element, "multiline")) return "textarea";
  if (tag === "select" || tag === "Select" || tag === "NativeSelect" || tag === "Autocomplete" || classes.includes("select") || boolAttr(element, "select"))
    return "select";
  if (tag === "input" && type === "range") return null;
  if (FIELD_TAGS.has(tag) || classes.includes("input")) {
    if (tag === "InputLabel" || tag === "FormHelperText" || tag === "FormLabel") return null;
    return "input";
  }
  return null;
}

function primaryIsCheckbox(element: JsxElement, type: string | undefined, classes: string[]): boolean {
  if (type === "checkbox" || type === "radio") return element.tag === "input";
  if (element.tag === "input" && (classes.includes("checkbox") || classes.includes("toggle") || classes.includes("radio") || classes.includes("range")))
    return true;
  return false;
}

function selectOptionText(element: JsxElement, ctx: RenderContext): string | undefined {
  const wanted = stringAttrText(element, ctx, "value", "defaultValue");
  const options: Array<{ value?: string; text: string }> = [];
  for (const child of element.children) {
    if (child.kind !== "element") continue;
    if (!/^(?:MenuItem|option|Option)$/.test(child.tag)) continue;
    const text = elementText(child, ctx).trim();
    if (!text) continue;
    options.push({ value: stringAttr(child, "value"), text });
  }
  if (options.length === 0) return undefined;
  if (wanted) {
    const match = options.find((option) => option.value === wanted || option.text === wanted);
    if (match) return match.text;
  }
  return options[0].text;
}

export function renderField(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const kind = fieldKindOf(element);
  if (kind === null) return null;
  const label = stringAttrText(element, ctx, "label", "aria-label", "ariaLabel");
  const placeholder = stringAttrText(element, ctx, "placeholder");
  const helper = stringAttrText(element, ctx, "helperText");
  let value = stringAttrText(element, ctx, "value", "defaultValue");
  if (value === undefined && kind === "select") value = (selectOptionText(element, ctx) ?? elementText(element, ctx)) || undefined;
  if (value === undefined && kind === "textarea") value = elementText(element, ctx) || undefined;
  const tag = element.tag;
  const classes = stringAttr(element, "className", "class")?.split(/\s+/).filter(Boolean) ?? [];
  const variant = stringAttr(element, "variant") ?? (ctx.framework === "mui" ? "outlined" : "outlined");
  const error = boolAttr(element, "error");
  const rowsAttr = attrPrimitive(element.attrs.rows);
  const multiline = kind === "textarea";
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  let fieldHeight = style.height ?? ctx.theme.fieldHeight;
  if (tag === "input" || classes.includes("input")) fieldHeight = style.height ?? (ctx.framework === "daisyui" ? 48 : ctx.theme.fieldHeight);
  if (variant === "standard") fieldHeight = style.height ?? 40;
  if (multiline) fieldHeight = style.height ?? (typeof rowsAttr === "number" ? Math.max(80, rowsAttr * 22 + 24) : 96);
  fieldHeight = Math.max(32, Math.round(fieldHeight));
  const w = Math.max(1, Math.round(width));
  const errorColor = error ? ctx.theme.error : undefined;
  const border = style.border !== undefined ? style.border : { color: errorColor ?? ctx.theme.border, width: 1 };
  const fill = style.fill ?? ctx.theme.surface;
  const radius = style.radius ?? ctx.theme.fieldRadius;
  const glyphSize = 24;
  const contentWidth = w - 24 - (kind === "select" ? glyphSize + 4 : 0);
  const children: DesignNode[] = [];
  const type = stringAttr(element, "type");
  let shownValue = value;
  if (shownValue !== undefined && type === "password") shownValue = "•".repeat(Math.min(12, shownValue.length));
  const hasValue = shownValue !== undefined && shownValue !== "";
  const labelColor = errorColor ?? ctx.theme.muted;
  const adjustTextWidth = Math.max(10, contentWidth);
  if (hasValue) {
    if (label) {
      const labelNode = makeText(label, adjustTextWidth, 12, 400, labelColor, "left");
      labelNode.x = 12;
      labelNode.y = 8;
      children.push(labelNode);
      const valueNode = makeText(shownValue!, adjustTextWidth, 16, 400, style.color ?? ctx.theme.text, "left");
      valueNode.x = 12;
      valueNode.y = 27;
      children.push(valueNode);
    } else {
      const valueNode = makeText(shownValue!, adjustTextWidth, 16, 400, style.color ?? ctx.theme.text, "left");
      valueNode.x = 12;
      valueNode.y = Math.round((fieldHeight - valueNode.h) / 2);
      children.push(valueNode);
    }
  } else if (label && placeholder) {
    const labelNode = makeText(label, adjustTextWidth, 12, 400, labelColor, "left");
    labelNode.x = 12;
    labelNode.y = 8;
    children.push(labelNode);
    const placeholderNode = makeText(placeholder, adjustTextWidth, 16, 400, ctx.theme.muted, "left");
    placeholderNode.x = 12;
    placeholderNode.y = 27;
    children.push(placeholderNode);
  } else if (label) {
    const centered = multiline ? 14 : Math.round((fieldHeight - lineHeight(16)) / 2);
    const labelNode = makeText(label, adjustTextWidth, 16, 400, variant === "outlined" ? ctx.theme.muted : (style.color ?? ctx.theme.text), "left");
    labelNode.x = 12;
    labelNode.y = centered;
    children.push(labelNode);
  } else if (placeholder) {
    const placeholderNode = makeText(placeholder, adjustTextWidth, 16, 400, ctx.theme.muted, "left");
    placeholderNode.x = 12;
    placeholderNode.y = multiline ? 14 : Math.round((fieldHeight - lineHeight(16)) / 2);
    children.push(placeholderNode);
  } else if (kind === "select") {
    const emptyNode = makeText(placeholder ?? label ?? "Select", adjustTextWidth, 16, 400, ctx.theme.muted, "left");
    emptyNode.x = 12;
    emptyNode.y = Math.round((fieldHeight - lineHeight(16)) / 2);
    children.push(emptyNode);
  }
  if (kind === "select") {
    children.push(iconNode("Open", "ArrowDropDown", glyphSize, errorColor ?? ctx.theme.muted, w - glyphSize - 8, Math.round((fieldHeight - glyphSize) / 2)));
  }
  const fieldName = label || placeholder || (kind === "select" ? "Select" : kind === "textarea" ? "Text area" : "Input");
  const fieldNode = createNode("frame", {
    name: fieldName,
    x: 0,
    y: 0,
    w,
    h: fieldHeight,
    fill,
    radius,
    border,
    component: kind,
    children,
  });
  if (style.opacity !== undefined) fieldNode.opacity = style.opacity;
  if (!helper) return fieldNode;
  const helperNode = makeText(helper, w, 12, 400, errorColor ?? ctx.theme.muted, "left", "Helper text");
  helperNode.x = 4;
  helperNode.y = fieldHeight + 4;
  const outer = createNode("frame", {
    name: fieldName,
    x: 0,
    y: 0,
    w,
    h: fieldHeight + 4 + helperNode.h,
    fill: "none",
    radius: 0,
    children: [fieldNode, helperNode],
  });
  if (style.opacity !== undefined) outer.opacity = style.opacity;
  return outer;
}

// ------------------------------------------------------------ toggles and small controls

export function toggleControl(kind: "checkbox" | "switch" | "radio", checked: boolean, ctx: RenderContext, withComponent = true): DesignNode {
  if (kind === "switch") {
    const track = createNode("frame", {
      name: "Switch",
      x: 0,
      y: 0,
      w: 40,
      h: 22,
      fill: checked ? ctx.theme.primary : ctx.theme.border,
      radius: 999,
      ...(withComponent ? { component: "switch" } : {}),
      children: [
        createNode("ellipse", {
          name: "Thumb",
          x: checked ? 20 : 2,
          y: 2,
          w: 18,
          h: 18,
          fill: "#FFFFFF",
          radius: 0,
          border: { color: ctx.theme.border, width: 1 },
        }),
      ],
    });
    return track;
  }
  if (kind === "radio") {
    const control = createNode("frame", {
      name: "Radio",
      x: 0,
      y: 0,
      w: 20,
      h: 20,
      fill: ctx.theme.surface,
      radius: 999,
      border: { color: checked ? ctx.theme.primary : ctx.theme.border, width: 2 },
      ...(withComponent ? { component: "radio" } : {}),
      children: checked ? [createNode("ellipse", { name: "Dot", x: 4, y: 4, w: 8, h: 8, fill: ctx.theme.primary, radius: 0 })] : [],
    });
    return control;
  }
  const control = createNode("frame", {
    name: "Checkbox",
    x: 0,
    y: 0,
    w: 20,
    h: 20,
    fill: checked ? ctx.theme.primary : ctx.theme.surface,
    radius: 2,
    border: { color: checked ? ctx.theme.primary : ctx.theme.border, width: 2 },
    ...(withComponent ? { component: "checkbox" } : {}),
    children: checked ? [iconNode("Checked", "Check", 14, ctx.theme.onPrimary, 3, 3)] : [],
  });
  return control;
}

export function toggleKindOf(element: JsxElement): "checkbox" | "switch" | "radio" | null {
  const tag = element.tag;
  if (tag === "Checkbox") return "checkbox";
  if (tag === "Switch") return "switch";
  if (tag === "Radio") return "radio";
  if (tag === "input") {
    const type = stringAttr(element, "type");
    const classes = stringAttr(element, "className", "class")?.split(/\s+/) ?? [];
    if (type === "checkbox" || classes.includes("checkbox") || classes.includes("toggle"))
      return classes.includes("toggle") || classes.includes("switch") ? "switch" : "checkbox";
    if (type === "radio" || classes.includes("radio")) return "radio";
  }
  if (tag === "label" || tag === "span") {
    const classes = stringAttr(element, "className", "class")?.split(/\s+/) ?? [];
    if (classes.includes("toggle")) return "switch";
    if (classes.includes("checkbox")) return "checkbox";
    if (classes.includes("radio")) return "radio";
  }
  return null;
}

export function renderToggleElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const kind = toggleKindOf(element);
  if (!kind) return null;
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const checked = boolAttr(element, "checked") || boolAttr(element, "defaultChecked") || boolAttr(element, "defaultChecked");
  const label = stringAttrText(element, ctx, "label", "aria-label", "ariaLabel");
  const w = Math.max(1, Math.round(width));
  if (!label) {
    const control = toggleControl(kind, checked, ctx);
    if (style.opacity !== undefined) control.opacity = style.opacity;
    return control;
  }
  const control = toggleControl(kind, checked, ctx, false);
  const text = makeText(label, Math.max(10, w - control.w - 8), 15, 400, style.color ?? ctx.color ?? ctx.theme.text, "left");
  const rowHeight = Math.max(control.h, text.h);
  control.y = Math.round((rowHeight - control.h) / 2);
  text.x = control.w + 8;
  text.y = Math.round((rowHeight - text.h) / 2);
  const row = createNode("frame", {
    name: label,
    x: 0,
    y: 0,
    w: Math.min(w, control.w + 8 + text.w),
    h: rowHeight,
    fill: "none",
    radius: 0,
    component: kind,
    children: [control, text],
  });
  if (style.opacity !== undefined) row.opacity = style.opacity;
  return row;
}

export function renderFormControlLabel(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx).trim();
  const controlProp = element.attrs.control;
  let kind: "checkbox" | "switch" | "radio" = "checkbox";
  let checked = false;
  if (controlProp?.kind === "jsx") {
    const control = controlProp.node;
    kind = toggleKindOf(control) ?? (control.tag === "Switch" ? "switch" : control.tag === "Radio" ? "radio" : "checkbox");
    checked = boolAttr(control, "checked") || boolAttr(control, "defaultChecked");
    if (controlProp.node.children.length > 0 && control.tag !== "Checkbox" && control.tag !== "Switch" && control.tag !== "Radio") {
      // e.g. control={<Checkbox checked />}
      const kindFromChild = control.children.find((child): child is JsxElement => child.kind === "element" && toggleKindOf(child) !== null);
      if (kindFromChild) {
        kind = toggleKindOf(kindFromChild)!;
        checked = checked || boolAttr(kindFromChild, "checked") || boolAttr(kindFromChild, "defaultChecked");
      }
    }
  } else if (boolAttr(element, "checked")) checked = true;
  const control = toggleControl(kind, checked, ctx, false);
  const text = label ? makeText(label, Math.max(10, width - control.w - 8), 15, 400, ctx.color ?? ctx.theme.text, "left") : null;
  const rowHeight = Math.max(control.h, text?.h ?? 0);
  const contentWidth = control.w + (text ? 8 + text.w : 0);
  const row = createNode("frame", {
    name: label || (kind === "switch" ? "Switch" : kind === "radio" ? "Radio" : "Checkbox"),
    x: 0,
    y: 0,
    w: Math.min(width, Math.max(1, contentWidth)),
    h: rowHeight,
    fill: "none",
    radius: 0,
    component: kind,
    children: [],
  });
  control.x = 0;
  control.y = Math.round((rowHeight - control.h) / 2);
  row.children.push(control);
  if (text) {
    text.x = control.w + 8;
    text.y = Math.round((rowHeight - text.h) / 2);
    row.children.push(text);
  }
  const style = boxStyleOf(element, ctx);
  if (style.opacity !== undefined) row.opacity = style.opacity;
  return row;
}

export function renderSlider(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const w = Math.max(40, Math.round(width));
  const value = attrPrimitive(element.attrs.value) ?? attrPrimitive(element.attrs.defaultValue);
  const percent = typeof value === "number" ? Math.max(0, Math.min(100, value)) : 50;
  const label = stringAttrText(element, ctx, "label", "aria-label");
  const children: DesignNode[] = [];
  const track = createNode("frame", {
    name: "Track",
    x: 0,
    y: 0,
    w,
    h: 4,
    fill: ctx.theme.subtle,
    radius: 2,
    children: [
      createNode("rect", {
        name: "Fill",
        x: 0,
        y: 0,
        w: Math.max(1, Math.round((w * percent) / 100)),
        h: 4,
        fill: style.color ?? ctx.theme.primary,
        radius: 2,
      }),
      createNode("ellipse", {
        name: "Knob",
        x: Math.max(0, Math.round((w * percent) / 100) - 8),
        y: -6,
        w: 16,
        h: 16,
        fill: style.color ?? ctx.theme.primary,
        radius: 0,
      }),
    ],
  });
  if (label) {
    const textNode = makeText(label, w, 14, 400, ctx.theme.text, "left");
    track.y = textNode.h + 8;
    children.push(textNode, track);
    const node = createNode("frame", { name: label, x: 0, y: 0, w, h: textNode.h + 8 + 16, fill: "none", radius: 0, component: "slider", children });
    if (style.opacity !== undefined) node.opacity = style.opacity;
    return node;
  }
  children.push(track);
  const node = createNode("frame", { name: "Slider", x: 0, y: 0, w, h: 16, fill: "none", radius: 0, component: "slider", children });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}
