// Draws the fields of a form by kind, the way the Material renderers do.

import { createNode, type DesignNode } from "../design/model.ts";
import { type ControlKind, type FormContext, translate } from "./controls.ts";
import { COLORS, line, text } from "./form-parts.ts";
import { humanize, isObject } from "./schema.ts";

/** The layers of a field and how high they are together. */
export interface Field {
  children: DesignNode[];
  height: number;
}

export const FIELD_HEIGHT = 48;
const READONLY_HEIGHT = 44;
const TEXTAREA_HEIGHT = 94;

const STRETCHED: Partial<DesignNode> = { resize: { x: "stretch" } };

export function drawCheckbox(label: string, isOn: boolean, width: number): Field {
  const box = createNode("rect", {
    name: "Box",
    x: 3,
    y: 15,
    w: 18,
    h: 18,
    radius: 2,
    fill: isOn ? COLORS.accent : "#FFFFFF",
    border: { color: isOn ? COLORS.accent : COLORS.label, width: 2 },
  });
  return { children: [box, text("Choice", label, 32, 13, width - 32, 16)], height: FIELD_HEIGHT };
}

export function drawSwitch(label: string, isOn: boolean, width: number): Field {
  const track = createNode("rect", { name: "Track", x: 0, y: 17, w: 34, h: 14, radius: 7, fill: isOn ? "#7FA2B5" : "#9E9E9E" });
  const knob = createNode("ellipse", {
    name: "Knob",
    x: isOn ? 17 : -3,
    y: -3,
    w: 20,
    h: 20,
    fill: isOn ? COLORS.accent : "#FAFAFA",
    border: { color: COLORS.rule, width: 1 },
  });
  track.children.push(knob);
  return { children: [track, text("Choice", label, 46, 13, width - 46, 16)], height: FIELD_HEIGHT };
}

/** Radio buttons beside each other, in as many rows as they need. */
export function drawRadios(label: string, choices: string[], width: number): Field {
  const children = label ? [text("Label", label, 0, 0, width, 12, { textColor: COLORS.label })] : [];
  let x = 0;
  let y = label ? 20 : 4;
  for (const choice of choices.length > 0 ? choices.slice(0, 8) : ["Option A", "Option B"]) {
    const w = Math.min(width, Math.ceil(choice.length * 8.5) + 52);
    if (x > 0 && x + w > width) {
      x = 0;
      y += 36;
    }
    children.push(
      createNode("ellipse", { name: "Radio", x: x + 2, y: y + 2, w: 18, h: 18, fill: "#FFFFFF", border: { color: COLORS.label, width: 2 } }),
      text("Choice", choice, x + 28, y, w - 28, 16),
    );
    x += w;
  }
  return { children, height: y + 28 };
}

export function drawReadonly(label: string, value: string, width: number): Field {
  const children = label ? [text("Label", label.replace(/\*$/, ""), 0, 0, width, 12, { textColor: COLORS.label, ...STRETCHED })] : [];
  children.push(text("Value", value || "-", 0, label ? 19 : 11, width, 16, STRETCHED));
  return { children, height: READONLY_HEIGHT };
}

const GLYPHS: Partial<Record<ControlKind, string>> = { select: "▾", autocomplete: "▾", date: "▦" };

/** A field to type or pick in; the label moves up when there is a value. */
export function drawInput(kind: ControlKind, label: string, value: string, width: number, isEnabled: boolean): Field {
  const glyph = GLYPHS[kind];
  const inner = glyph ? width - 28 : width;
  const height = kind === "textarea" ? TEXTAREA_HEIGHT : FIELD_HEIGHT;
  const children = value
    ? [text("Label", label, 0, 0, inner, 12, { textColor: COLORS.label, ...STRETCHED }), text("Value", value, 0, 20, inner, 16, STRETCHED)]
    : [text("Label", label, 0, 20, inner, 16, { textColor: COLORS.label, ...STRETCHED })];
  if (glyph)
    children.push(text("Glyph", glyph, width - 26, 17, 20, 20, { textColor: COLORS.label, align: "right", resize: { x: "right" }, visible: isEnabled }));
  children.push({ ...line("Underline", height - 1, width, COLORS.line), visible: isEnabled });
  return { children, height };
}

const MAX_COLUMNS = 10;

/** A list of objects as a table with a column for each property and one empty row. */
export function drawTable(label: string, schema: Record<string, unknown> | undefined, width: number, messages: FormContext["messages"]): Field {
  const children = label ? [text("Label", label, 0, 0, width, 16, { fontWeight: 600 })] : [];
  const y = label ? 30 : 0;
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
  return { children, height: y + 85 };
}
