// Draws the elements a server-driven module adds to JSONForms: buttons, icons, pictures and tables with columns.

import { isMuiVariant, muiIcon } from "../icons/mui-icons.ts";
import { createNode, type DesignNode, type IconRef, type JsonFormsElement } from "../design/model.ts";
import { type FormContext, type Messages, translate } from "./controls.ts";
import { COLORS, line, optionsOf, plainFrame, text } from "./form-parts.ts";
import { choicesOf, humanize, isObject, resolveScope } from "./schema.ts";

/** The button of a search, which leads to the page with the results. */
export const SEARCH_LAYER = "Search";

const BUTTON_HEIGHT = 36;
const ROW_HEIGHT = 40;
const SAMPLE_ROWS = 3;

/** The icon behind a MUI component name such as `SearchIcon` or `DescriptionOutlinedIcon`. */
export function moduleIcon(name: unknown, fallback: string): IconRef {
  const base = (typeof name === "string" && name ? name : fallback).replace(/Icon$/, "");
  const [, stem = base, style = "Filled"] = /^(.+?)(Outlined|Rounded|Sharp|TwoTone)$/.exec(base) ?? [];
  const variant = style.charAt(0).toLowerCase() + style.slice(1);
  return muiIcon(stem, isMuiVariant(variant) ? variant : "filled");
}

const iconLayer = (name: string, icon: IconRef, x: number, y: number, size: number, color: string): DesignNode =>
  createNode("icon", { name, icon, x, y, w: size, h: size, textColor: color });

const labelOf = (element: JsonFormsElement, messages: Messages | undefined): string =>
  typeof element.label === "string" ? translate(element.label, messages) : "";

function button(name: string, icon: IconRef | null, variant: "contained" | "text"): DesignNode {
  const color = variant === "contained" ? "#FFFFFF" : COLORS.accent;
  const left = icon ? 40 : 16;
  const label = Math.ceil(name.length * 8) + 4;
  const node = plainFrame(name, left + label + 16, {
    h: BUTTON_HEIGHT,
    fill: variant === "contained" ? COLORS.accent : "none",
    radius: 4,
    component: "button",
  });
  if (icon) node.children.push(iconLayer("Icon", icon, 14, 9, 18, color));
  node.children.push(text("Text", name, left, 9, label, 14, { fontWeight: 500, textColor: color }));
  return node;
}

export function drawButton(element: JsonFormsElement, messages?: Messages, variant: "contained" | "text" = "contained"): DesignNode {
  const { icon } = optionsOf(element);
  const node = button(labelOf(element, messages) || element.type, variant === "text" && !icon ? null : moduleIcon(icon, "Launch"), variant);
  node.jsonforms = element;
  return node;
}

export function drawSearchButton(): DesignNode {
  return button(SEARCH_LAYER, moduleIcon(undefined, "Search"), "contained");
}

export function drawIcon(element: JsonFormsElement, messages?: Messages): DesignNode {
  const node = iconLayer(labelOf(element, messages) || "Icon", moduleIcon(optionsOf(element).icon, "DescriptionOutlined"), 0, 0, 24, COLORS.label);
  node.jsonforms = element;
  return node;
}

export function drawImage(element: JsonFormsElement, messages?: Messages): DesignNode {
  return createNode("image", { name: labelOf(element, messages) || "Image", w: 240, h: 160, radius: 0, jsonforms: element });
}

// ------------------------------------------------------------ tables

const SAMPLES: Record<string, string> = {
  float: "1.50",
  currency: "1,234.00",
  date: "2026-01-31",
  dateTime: "01-31 08:30",
  time: "08:30",
};
const FORMATS: Record<string, string> = { date: "date", "date-time": "dateTime", time: "time" };

/** What a cell could hold, by the renderer of its column and the type of its field. */
function sampleOf(column: Record<string, unknown>, field: Record<string, unknown> | undefined, row: number): string {
  const { renderer } = column;
  const id = isObject(renderer) ? renderer.rendererId : renderer;
  const choices = choicesOf(field);
  if (id === "checkbox" || field?.type === "boolean") return row % 2 === 0 ? "☑" : "☐";
  if (id === "number" || field?.type === "integer") {
    return String(row + 1).padStart(isObject(renderer) && typeof renderer.digitPadding === "number" ? renderer.digitPadding : 0, "0");
  }
  if (choices.length > 0) return choices[row % choices.length];
  return SAMPLES[String(id)] ?? SAMPLES[FORMATS[String(field?.format)]] ?? (field?.type === "number" ? SAMPLES.float : `Text ${row + 1}`);
}

/** Draws a table with its switches, columns and row actions; returns its height. */
export function drawCollection(children: DesignNode[], element: JsonFormsElement, width: number, { dataSchema, messages }: FormContext): number {
  const options = optionsOf(element);
  const columns = (options.columns as unknown[]).filter(isObject);
  const actions = (Array.isArray(options.actions) ? options.actions : []).filter(isObject);
  let y = 0;
  for (const name of switchesOf(resolveScope(dataSchema, element.scope))) {
    children.push(
      createNode("rect", { name: "Track", x: 3, y: y + 11, w: 34, h: 14, radius: 7, fill: "#9E9E9E" }),
      createNode("ellipse", { name: "Knob", x: 0, y: y + 8, w: 20, h: 20, fill: "#FAFAFA", border: { color: COLORS.rule, width: 1 } }),
      text("Switch", name, 46, y + 8, width - 46, 16),
    );
    y += 40;
  }

  const actionsWidth = actions.length * 36;
  const cell = (width - actionsWidth) / Math.max(1, columns.length);
  const cellText = (name: string, content: string, index: number, weight: number): DesignNode =>
    text(name, content, Math.round(index * cell) + 8, 12, Math.max(1, Math.floor(cell) - 16), 13, { fontWeight: weight });
  const titleOf = ({ label, accessor }: Record<string, unknown>): string =>
    typeof label === "string" ? translate(label, messages) : humanize(String(accessor ?? ""));

  const head = createNode("rect", { name: "Table header", x: 0, y, w: width, h: ROW_HEIGHT, radius: 0, fill: COLORS.bar });
  head.children = columns.map((column, index) => cellText("Column", titleOf(column), index, 600));
  children.push(head);
  y += ROW_HEIGHT;
  for (let index = 0; index < SAMPLE_ROWS; index += 1) {
    const row = createNode("rect", { name: "Row", x: 0, y, w: width, h: ROW_HEIGHT, radius: 0, fill: "#FFFFFF" });
    row.children = columns.map((column, at) => {
      const path = String(column.accessor ?? "").replaceAll(".", "/properties/");
      return cellText("Cell", sampleOf(column, resolveScope(dataSchema, `${element.scope}/items/properties/${path}`), index), at, 400);
    });
    actions.forEach((action, at) => {
      const name = labelOf(action as JsonFormsElement, messages) || "Action";
      const area = plainFrame(name, 32, { x: width - actionsWidth + at * 36, y: 4, h: 32, component: "button" });
      area.children.push(iconLayer(name, moduleIcon(optionsOf(action as JsonFormsElement).icon, "Launch"), 6, 6, 20, COLORS.accent));
      row.children.push(area);
    });
    children.push(row, line("Underline", y + ROW_HEIGHT - 1, width, COLORS.rule));
    y += ROW_HEIGHT;
  }
  return y;
}

/** Labels of the boolean parameters the service of a list takes. */
function switchesOf(schema: Record<string, unknown> | undefined): string[] {
  const link: unknown = Array.isArray(schema?.links) ? schema.links[0] : undefined;
  const parameters = isObject(link) && isObject(link.hrefSchema) && isObject(link.hrefSchema.properties) ? link.hrefSchema.properties : {};
  return Object.entries(parameters).flatMap(([name, value]) =>
    isObject(value) && value.type === "boolean" ? [typeof value.title === "string" ? value.title : name] : [],
  );
}
