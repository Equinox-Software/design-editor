// Draws a JSONForms form at its real width, the way the Material renderers do:
// full-width fields with a label inside and a line below, rows that share the
// width, groups with a heading. Pure data, no DOM.

import { createNode, type DesignNode, type JsonFormsElement } from "../design/model.ts";
import { CONTENT_LAYERS, controlInfo, isLayoutElement, readElements, stripElements, translate, type FormContext } from "./controls.ts";
import { COLORS, line, type Options, optionsOf, plainFrame, text } from "./form-parts.ts";
import { drawButton, drawCollection, drawIcon, drawImage, drawSearchButton } from "./module-parts.ts";
import { humanize, isObject, resolveScope } from "./schema.ts";
import { walkNodes } from "../design/tree.ts";
import { wrapLines } from "../geometry/row-wrapping.ts";

const PAGE_PADDING = 24;
const COLUMN_GAP = 19;
const ROW_GAP = 16;
const GRID_GAP = 8;
const GRID_COLUMNS = 12;
const FIELD_HEIGHT = 48;
const READONLY_HEIGHT = 44;

/** Width of the form area on a desktop page. */
const FORM_WIDTH = 1270;

// ------------------------------------------------------------ controls

const PART_NAMES = new Set(["Underline", "Value", "Choice"]);

/** Whether a control was drawn by this module rather than as a small preview. */
export function isFormControl(node: DesignNode): boolean {
  return node.children.some((child) => PART_NAMES.has(child.name));
}

const GLYPHS: Partial<Record<string, string>> = { select: "▾", autocomplete: "▾", date: "▦" };

/** Fills a control's layer for a width; its height follows from the kind. */
export function drawFormControl(
  node: DesignNode,
  width: number,
  { dataSchema, messages, isReadonly: isShownOnly = false }: FormContext,
  isEnabled = true,
): void {
  const element = node.jsonforms!;
  const options = optionsOf(element);
  const info = controlInfo(element, dataSchema, messages);
  const schema = resolveScope(dataSchema, element.scope);
  const isReadonly = isShownOnly || options.readonly === true || options.readOnly === true || schema?.readOnly === true;
  const label = info.label && info.required ? `${info.label}*` : info.label;
  const preset = schema?.default;
  const value = preset === undefined || typeof preset === "object" ? "" : translate(choiceTitle(schema, preset) ?? String(preset), messages);
  const children: DesignNode[] = [];
  let height = FIELD_HEIGHT;

  if (info.kind === "checkbox" || info.kind === "switch") {
    if (info.kind === "checkbox") {
      children.push(
        createNode("rect", {
          name: "Box",
          x: 3,
          y: 15,
          w: 18,
          h: 18,
          radius: 2,
          fill: preset === true ? COLORS.accent : "#FFFFFF",
          border: { color: preset === true ? COLORS.accent : COLORS.label, width: 2 },
        }),
      );
    } else {
      const track = createNode("rect", { name: "Track", x: 0, y: 17, w: 34, h: 14, radius: 7, fill: preset === true ? "#7FA2B5" : "#9E9E9E" });
      track.children.push(
        createNode("ellipse", {
          name: "Knob",
          x: preset === true ? 17 : -3,
          y: -3,
          w: 20,
          h: 20,
          fill: preset === true ? COLORS.accent : "#FAFAFA",
          border: { color: COLORS.rule, width: 1 },
        }),
      );
      children.push(track);
    }
    const left = info.kind === "checkbox" ? 32 : 46;
    children.push(text("Choice", label, left, 13, width - left, 16));
  } else if (info.kind === "radio") {
    if (label) children.push(text("Label", label, 0, 0, width, 12, { textColor: COLORS.label }));
    let x = 0;
    let y = label ? 20 : 4;
    for (const choice of info.choices.length > 0 ? info.choices.slice(0, 8) : ["Option A", "Option B"]) {
      const optionWidth = Math.min(width, Math.ceil(choice.length * 8.5) + 52);
      if (x > 0 && x + optionWidth > width) {
        x = 0;
        y += 36;
      }
      children.push(createNode("ellipse", { name: "Radio", x: x + 2, y: y + 2, w: 18, h: 18, fill: "#FFFFFF", border: { color: COLORS.label, width: 2 } }));
      children.push(text("Choice", choice, x + 28, y, optionWidth - 28, 16));
      x += optionWidth;
    }
    height = y + 28;
  } else if (info.kind === "array" && Array.isArray(options.columns)) {
    height = drawCollection(children, element, width, { dataSchema, messages });
    height = drawDetail(children, element, width, height, { dataSchema, messages });
  } else if (info.kind === "array") {
    height = drawTable(children, label, schema, width, messages);
  } else if (isReadonly) {
    if (label) children.push(text("Label", label.replace(/\*$/, ""), 0, 0, width, 12, { textColor: COLORS.label, resize: { x: "stretch" } }));
    children.push(text("Value", value || "-", 0, label ? 19 : 11, width, 16, { resize: { x: "stretch" } }));
    height = READONLY_HEIGHT;
  } else {
    const glyph = GLYPHS[info.kind];
    const inner = glyph ? width - 28 : width;
    height = info.kind === "textarea" ? 94 : FIELD_HEIGHT;
    if (value) {
      children.push(
        text("Label", label, 0, 0, inner, 12, { textColor: COLORS.label, resize: { x: "stretch" } }),
        text("Value", value, 0, 20, inner, 16, { resize: { x: "stretch" } }),
      );
    } else {
      children.push(text("Label", label, 0, 20, inner, 16, { textColor: COLORS.label, resize: { x: "stretch" } }));
    }
    if (glyph)
      children.push(text("Glyph", glyph, width - 26, 17, 20, 20, { textColor: COLORS.label, align: "right", resize: { x: "right" }, visible: isEnabled }));
    children.push({ ...line("Underline", height - 1, width, COLORS.line), visible: isEnabled });
  }

  node.w = width;
  node.h = height;
  node.children = children;
}

function choiceTitle(schema: Record<string, unknown> | undefined, value: unknown): string | undefined {
  const variants = Array.isArray(schema?.oneOf) ? schema.oneOf : [];
  const match = variants.find((variant) => isObject(variant) && variant.const === value) as Record<string, unknown> | undefined;
  return typeof match?.title === "string" ? match.title : undefined;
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

const MAX_COLUMNS = 10;

function drawTable(
  children: DesignNode[],
  label: string,
  schema: Record<string, unknown> | undefined,
  width: number,
  messages: FormContext["messages"],
): number {
  let y = 0;
  if (label) {
    children.push(text("Label", label, 0, 0, width, 16, { fontWeight: 600 }));
    y = 30;
  }
  const items = isObject(schema?.items) ? schema.items : {};
  const columns = Object.entries(isObject(items.properties) ? items.properties : {}).slice(0, MAX_COLUMNS);
  const titles = columns.map(([key, column]) => (isObject(column) && typeof column.title === "string" ? translate(column.title, messages) : humanize(key)));
  const cell = width / Math.max(1, titles.length);
  const head = createNode("rect", { name: "Table header", x: 0, y, w: width, h: 40, radius: 0, fill: COLORS.bar });
  titles.forEach((title, index) => head.children.push(text("Column", title, Math.round(index * cell) + 8, 11, Math.floor(cell) - 16, 13, { fontWeight: 600 })));
  const row = createNode("rect", { name: "Row", x: 0, y: y + 40, w: width, h: 44, radius: 0, fill: "#FFFFFF" });
  (titles.length > 0 ? titles : [""]).forEach((_title, index) =>
    row.children.push(text("Cell", "-", Math.round(index * cell) + 8, 13, Math.max(1, Math.floor(cell) - 16), 13)),
  );
  children.push(head, row, line("Underline", y + 84, width, COLORS.rule));
  return y + 85;
}

// ------------------------------------------------------------ rules

/** Validates like a JSON schema validator does, for the keywords conditions are written with. */
export function accepts(schema: unknown, value: unknown): boolean {
  if (!isObject(schema)) return schema !== false;
  const all = (key: string): unknown[] => (Array.isArray(schema[key]) ? schema[key] : []);
  if ("const" in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) return false;
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) return false;
  if (schema.type !== undefined && ![schema.type].flat().some((type) => isOfType(type, value))) return false;
  if ("not" in schema && accepts(schema.not, value)) return false;
  if (all("allOf").some((part) => !accepts(part, value))) return false;
  if (all("anyOf").length > 0 && !all("anyOf").some((part) => accepts(part, value))) return false;
  if (all("oneOf").length > 0 && all("oneOf").filter((part) => accepts(part, value)).length !== 1) return false;
  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) return false;
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) return false;
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) return false;
    if (typeof schema.maximum === "number" && value > schema.maximum) return false;
  }
  if (Array.isArray(value) && typeof schema.minItems === "number" && value.length < schema.minItems) return false;
  if (isObject(value)) {
    if (all("required").some((key) => value[String(key)] === undefined)) return false;
    for (const [key, part] of Object.entries(isObject(schema.properties) ? schema.properties : {}))
      if (value[key] !== undefined && !accepts(part, value[key])) return false;
  }
  return true;
}

function isOfType(type: unknown, value: unknown): boolean {
  if (type === "null") return value === null;
  if (type === "array") return Array.isArray(value);
  if (type === "object") return isObject(value);
  if (type === "integer") return Number.isInteger(value);
  return typeof value === type;
}

/** What a new form holds: the defaults of its schema. */
function initialData(schema: unknown): unknown {
  if (!isObject(schema)) return undefined;
  if (schema.default !== undefined) return schema.default;
  if (!isObject(schema.properties)) return undefined;
  const entries = Object.entries(schema.properties).map(([key, part]) => [key, initialData(part)] as const);
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined));
}

/** How a rule leaves an element in a form nobody has filled in yet. */
function initialState(element: JsonFormsElement, dataSchema: unknown): { isShown: boolean; isEnabled: boolean } {
  const { effect, condition } = element.rule ?? {};
  if (!condition || condition.schema === undefined) return { isShown: true, isEnabled: true };
  const scoped = condition.scope === "#" ? (dataSchema as Record<string, unknown> | undefined) : resolveScope(dataSchema, condition.scope);
  const holds = accepts(condition.schema, initialData(scoped));
  return {
    isShown: effect === "SHOW" ? holds : effect === "HIDE" ? !holds : true,
    isEnabled: effect === "ENABLE" ? holds : effect === "DISABLE" ? !holds : true,
  };
}

// ------------------------------------------------------------ layouts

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
