// Draws a JSONForms form at its real width, the way the Material renderers do:
// full-width fields with a label inside and a line below, rows that share the
// width, groups with a heading. Pure data, no DOM.

import { createNode, type DesignNode, type JsonFormsElement } from "../design/model.ts";
import { CONTENT_LAYERS, controlInfo, isLayoutElement, readElements, stripElements, translate, type FormContext } from "./controls.ts";
import { COLORS, type Options, optionsOf, plainFrame, text } from "./form-parts.ts";
import { drawButton, drawCollection, drawIcon, drawImage, drawSearchButton } from "./module-parts.ts";
import { humanize, isObject, resolveScope } from "./schema.ts";
import { walkNodes } from "../design/tree.ts";
import { wrapLines } from "../geometry/row-wrapping.ts";
import { drawCheckbox, drawInput, drawRadios, drawReadonly, drawSwitch, drawTable, FIELD_HEIGHT, type Field } from "./form-fields.ts";
import { initialState } from "./form-rules.ts";

const PAGE_PADDING = 24;
const COLUMN_GAP = 19;
const ROW_GAP = 16;
const GRID_GAP = 8;
const GRID_COLUMNS = 12;
/** Width of the form area on a desktop page. */
const FORM_WIDTH = 1270;

const PART_NAMES = new Set(["Underline", "Value", "Choice"]);

/** Whether a control was drawn by this module rather than as a small preview. */
export function isFormControl(node: DesignNode): boolean {
  return node.children.some((child) => PART_NAMES.has(child.name));
}

function choiceTitle(schema: Record<string, unknown> | undefined, value: unknown): string | undefined {
  const variants = Array.isArray(schema?.oneOf) ? schema.oneOf : [];
  const match = variants.find((variant) => isObject(variant) && variant.const === value) as Record<string, unknown> | undefined;
  return typeof match?.title === "string" ? match.title : undefined;
}

/** Fills a control's layer for a width; its height follows from the kind. */
export function drawFormControl(node: DesignNode, width: number, context: FormContext, isEnabled = true): void {
  const { children, height } = drawField(node.jsonforms!, width, context, isEnabled);
  node.w = width;
  node.h = height;
  node.children = children;
}

function drawField(element: JsonFormsElement, width: number, context: FormContext, isEnabled: boolean): Field {
  const { dataSchema, messages } = context;
  const options = optionsOf(element);
  const { kind, choices, ...info } = controlInfo(element, dataSchema, messages);
  const schema = resolveScope(dataSchema, element.scope);
  const label = info.label && info.required ? `${info.label}*` : info.label;
  const preset = schema?.default;
  if (kind === "checkbox") return drawCheckbox(label, preset === true, width);
  if (kind === "switch") return drawSwitch(label, preset === true, width);
  if (kind === "radio") return drawRadios(label, choices, width);
  if (kind === "array") return Array.isArray(options.columns) ? drawRows(element, width, { dataSchema, messages }) : drawTable(label, schema, width, messages);
  const value = preset === undefined || typeof preset === "object" ? "" : translate(choiceTitle(schema, preset) ?? String(preset), messages);
  const isReadonly = context.isReadonly || options.readonly === true || options.readOnly === true || schema?.readOnly === true;
  return isReadonly ? drawReadonly(label, value, width) : drawInput(kind, label, value, width, isEnabled);
}

/** The rows a server delivers, with the details of the selected one below them. */
function drawRows(element: JsonFormsElement, width: number, context: FormContext): Field {
  const children: DesignNode[] = [];
  const height = drawCollection(children, element, width, context);
  return { children, height: drawDetail(children, element, width, height, context) };
}

/** What a table shows below itself for the selected row. Its scopes are relative to the row. */
function drawDetail(children: DesignNode[], table: JsonFormsElement, width: number, y: number, { dataSchema, messages }: FormContext): number {
  const { detail } = optionsOf(table);
  if (!isObject(detail) || typeof detail.type !== "string") return y;
  const definitions = isObject(dataSchema) ? dataSchema.$defs : undefined;
  const row = { ...resolveScope(dataSchema, `${table.scope}/items`), $defs: definitions };
  const form = drawElement(detail as JsonFormsElement, width - 32, { dataSchema: row, messages, isReadonly: true });
  // It is part of the options of the table, so its layers must not count as elements of the form.
  walkNodes([form], (node) => delete node.jsonforms);
  const paper = plainFrame("Row detail", width, { y: y + 12, h: form.h + 32, fill: "#FFFFFF", radius: 4, border: { color: COLORS.rule, width: 1 } });
  paper.children.push({ ...form, x: 16, y: 16 });
  children.push(paper);
  return y + 12 + paper.h;
}

function stackHeight(node: DesignNode): number {
  const shown = node.children.filter((child) => child.visible);
  const { dir, gap, wrap } = node.stack!;
  if (shown.length === 0) return 0;
  if (dir === "column") return shown.reduce((sum, child) => sum + child.h, 0) + gap * (shown.length - 1);
  const lines = wrap ? wrapLines(shown, node.w, gap) : [shown];
  return lines.reduce((sum, row) => sum + Math.max(...row.map((child) => child.h)), 0) + gap * (lines.length - 1);
}

/** Grid columns each child of a row takes: its own setting, else an equal share. */
function gridSpans(element: JsonFormsElement, children: JsonFormsElement[]): number[] {
  const own = optionsOf(element).childWidths;
  const widths = Array.isArray(own) ? own : [];
  const { lg, md, sm, xs } = optionsOf(element);
  const common = [lg, md, sm, xs].find((entry) => typeof entry === "number");
  const share = Math.max(1, Math.round(GRID_COLUMNS / Math.max(1, children.length)));
  return children.map((child, index) => {
    const sizes: Options = { ...(isObject(widths[index]) ? widths[index] : {}), ...optionsOf(child) };
    const size =
      [sizes.lg, sizes.md, sizes.sm, sizes.xs].find((entry) => typeof entry === "number") ?? (typeof widths[index] === "number" ? widths[index] : undefined);
    return Math.min(GRID_COLUMNS, Math.max(1, Number(size ?? common ?? share)));
  });
}

export function drawElement(element: JsonFormsElement, width: number, context: FormContext, isParentEnabled = true): DesignNode {
  const { isShown, isEnabled } = initialState(element, context.dataSchema);
  const node = drawShown(element, width, context, isParentEnabled && isEnabled);
  if (!isShown) node.visible = false;
  return node;
}

function drawShown(element: JsonFormsElement, width: number, context: FormContext, isEnabled: boolean): DesignNode {
  const jsonforms = stripElements(element);
  if (/^control$/i.test(element.type)) {
    const node = plainFrame(controlInfo(element, context.dataSchema, context.messages).label || "Control", width, { jsonforms, resize: { x: "stretch" } });
    if (element.scope || element.label) drawFormControl(node, width, context, isEnabled);
    else node.h = FIELD_HEIGHT;
    return node;
  }
  if (element.type === "Label") {
    const content = translate(typeof element.text === "string" ? element.text : typeof element.label === "string" ? element.label : "", context.messages);
    return text(content || "Label", content, 0, 0, width, 16, { fontWeight: 600, jsonforms, resize: { x: "stretch" } });
  }
  if (element.type === "Button") return drawButton(element, context.messages);
  if (element.type === "Icon") return drawIcon(element, context.messages);
  if (element.type === "Image") return drawImage(element, context.messages);
  const children = readElements(element);
  if (element.type === "Modal") return drawModal(element, children, width, context, isEnabled);
  if (!isLayoutElement(element) && children.length === 0) {
    const node = plainFrame(element.type, width, { h: FIELD_HEIGHT, border: { color: COLORS.rule, width: 1 }, jsonforms, resize: { x: "stretch" } });
    node.children.push(text("Type", humanize(element.type), 12, 14, width - 24, 14, { textColor: COLORS.label }));
    return node;
  }

  const isSearch = optionsOf(element).variant === "search";
  if (isSearch) context = { ...context, isReadonly: false };
  const label = typeof element.label === "string" ? translate(element.label, context.messages) : "";
  const isGrid = element.type === "AdvancedHorizontalLayout";
  const isRow = isGrid || element.type === "HorizontalLayout";
  const gap = isGrid ? GRID_GAP : isRow ? ROW_GAP : COLUMN_GAP;
  const node = plainFrame(label || element.type, width, {
    jsonforms,
    stack: { dir: isRow ? "row" : "column", gap, pad: 0, ...(isRow ? { wrap: true } : {}) },
    resize: { x: "stretch" },
  });
  if (!isRow) {
    if (label) node.children.push(heading(label, width, optionsOf(element).showHeaderBackground === true));
    node.children.push(...children.map((child) => drawElement(child, width, context, isEnabled)));
    if (isSearch) node.children.push(drawSearchButton());
  } else {
    const shown = children.filter((child) => initialState(child, context.dataSchema).isShown);
    const spans = isGrid ? gridSpans(element, children) : children.map(() => GRID_COLUMNS / Math.max(1, shown.length));
    const total = width + gap;
    node.children = children.map((child, index) =>
      drawElement(child, Math.max(40, Math.floor((total * spans[index]) / GRID_COLUMNS) - gap), context, isEnabled),
    );
  }
  node.h = stackHeight(node);
  return node;
}

/** The button of a dialog with the content of the dialog below, where it can be edited. */
function drawModal(element: JsonFormsElement, children: JsonFormsElement[], width: number, context: FormContext, isEnabled: boolean): DesignNode {
  const { jsonforms, ...button } = drawButton(stripElements(element), context.messages, "text");
  const inner = Math.min(width, 420) - 32;
  const card = plainFrame(CONTENT_LAYERS.dialog, inner + 32, {
    fill: "#FFFFFF",
    radius: 4,
    border: { color: COLORS.rule, width: 1 },
    stack: { dir: "column", gap: ROW_GAP, pad: 16 },
  });
  card.children = children.map((child) => drawElement(child, inner, context, isEnabled));
  card.h = stackHeight(card) + 32;
  const node = plainFrame(button.name, inner + 32, { jsonforms, stack: { dir: "column", gap: 8, pad: 0 } });
  node.children = [button, card];
  node.h = stackHeight(node);
  return node;
}

function heading(label: string, width: number, hasBackground: boolean): DesignNode {
  if (!hasBackground) return text("Label", label, 0, 0, width, 16, { fontWeight: 600, resize: { x: "stretch" } });
  const bar = createNode("rect", { name: "Header", x: 0, y: 0, w: width, h: 36, radius: 0, fill: COLORS.bar, resize: { x: "stretch" } });
  bar.children.push(text("Label", label, 8, 8, width - 16, 16, { fontWeight: 600 }));
  return bar;
}

/** A whole form as a screen. The data schema stays with it, so its controls keep their meaning. */
export function drawForm(name: string, uiSchema: JsonFormsElement, context: FormContext, width = FORM_WIDTH): DesignNode {
  const screen = createNode("frame", { name, x: 0, y: 0, w: width + PAGE_PADDING * 2, h: 0, fill: "#FFFFFF", radius: 0 });
  const form = drawElement(uiSchema, width, context);
  screen.children.push({ ...form, x: PAGE_PADDING, y: PAGE_PADDING });
  screen.h = Math.max(120, form.h + PAGE_PADDING * 2);
  if (context.dataSchema !== undefined) screen.formSchema = context.dataSchema;
  return screen;
}
