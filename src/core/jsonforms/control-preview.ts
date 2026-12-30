// Draws a small preview of a control, and keeps it in step with its schema.

import { type DesignDoc, type DesignNode, createNode } from "../design/model.ts";
import { estimateLines } from "../design/text-metrics.ts";
import { findParent } from "../design/tree.ts";
import { CHOICE_SEPARATOR, type ControlInfo, type ControlKind, type Messages, formContext, isModulePage, translate, controlInfo } from "./controls.ts";
import { isFormControl, drawFormControl } from "./form-layout.ts";
import { isObject } from "./schema.ts";

export function textNode(name: string, text: string, x: number, y: number, w: number, h: number, style: Partial<DesignNode> = {}): DesignNode {
  return createNode("text", { name, text, x, y, w, h, fill: "none", ...style });
}

function rectNode(name: string, x: number, y: number, w: number, h: number, style: Partial<DesignNode> = {}): DesignNode {
  return createNode("rect", { name, x, y, w, h, ...style });
}

const hasLabelNode = (type: string): boolean => type.endsWith("Group") || type === "Category";

/** Keeps the text of a Label and the decorative label of a Group/Category in sync with their metadata. */
export function refreshLabelNode(node: DesignNode, messages?: Messages): void {
  if (node.type === "text" && node.jsonforms?.type === "Label") {
    node.text = translate(String(node.jsonforms.text ?? node.jsonforms.label ?? ""), messages);
    node.name = node.text || "Label";
    return;
  }
  if (!node.jsonforms || !hasLabelNode(node.jsonforms.type) || isModulePage(node.jsonforms)) return;
  const label = typeof node.jsonforms.label === "string" ? translate(node.jsonforms.label, messages) : "";
  const bar = node.children.find((child) => child.name === "Header" && !child.jsonforms);
  if (bar) {
    const text = bar.children.find((child) => child.type === "text");
    if (text) text.text = label;
    return;
  }
  const index = node.children.findIndex((child) => child.type === "text" && child.name === "Label" && !child.jsonforms);
  if (!label) {
    if (index >= 0) node.children.splice(index, 1);
    return;
  }
  if (index >= 0) {
    node.children[index].text = label;
  } else {
    node.children.unshift(textNode("Label", label, 0, 0, 240, 18, { fontSize: 13, fontWeight: 600 }));
  }
}

/** Takes a text edited on the canvas over into the element that shows it; false when it is only decoration. */
export function relabelElement(doc: DesignDoc, node: DesignNode, content: string): boolean {
  if (node.jsonforms) {
    if (node.jsonforms.type !== "Label") return false;
    node.jsonforms[typeof node.jsonforms.text === "string" ? "text" : "label"] = content;
    return true;
  }
  let owner = findParent(doc.root, node.id);
  while (owner && !owner.jsonforms) owner = findParent(doc.root, owner.id);
  if (!owner?.jsonforms || isModulePage(owner.jsonforms)) return false;
  const { dataSchema, messages } = formContext(doc, owner.id);
  const element = owner.jsonforms;
  const labelOf = (value: unknown): string | undefined => (typeof value === "string" ? translate(value, messages) : undefined);
  const columns = isObject(element.options) && Array.isArray(element.options.columns) ? element.options.columns.filter(isObject) : [];
  const column = columns.find(({ label }) => labelOf(label) === node.text);
  const shown = element.type === "Control" ? controlInfo(element, dataSchema, messages).label : labelOf(element.label);
  const label = content.replace(/\*$/, "").trim();
  if (column) column.label = label;
  else if (shown && node.text.replace(/\*$/, "") === shown) {
    element.label = label;
    if (owner.name === shown) owner.name = label || element.type;
  } else return false;
  return true;
}

interface Preview {
  children: DesignNode[];
  height: number;
}

const LABEL_COLOR = "#5B6472";
const HINT_COLOR = "#707781";
const FIELD_LOOK: Partial<DesignNode> = { fill: "#FFFFFF", radius: 8, border: { color: "#C6CBD4", width: 1 } };

const WIDTHS: Partial<Record<ControlKind, number>> = { textarea: 280, checkbox: 210, switch: 210, slider: 260 };
const DEFAULT_WIDTH = 240;

/** The label above a control, and where the control starts below it. */
function drawLabel({ label }: ControlInfo, width: number): { children: DesignNode[]; top: number } {
  if (!label) return { children: [], top: 0 };
  return { children: [textNode("Label", label, 0, 0, width, 16, { fontSize: 12, fontWeight: 500, textColor: LABEL_COLOR })], top: 22 };
}

const besideLabel = ({ label }: ControlInfo, left: number, width: number): DesignNode[] =>
  label ? [textNode("Label", label, left, 4, width - left, 18, { fontSize: 13 })] : [];

function previewCheckbox(info: ControlInfo, width: number): Preview {
  const box = rectNode("Box", 0, 3, 18, 18, { fill: "#FFFFFF", radius: 4, border: { color: "#9AA3B2", width: 1 } });
  return { children: [box, ...besideLabel(info, 26, width)], height: 24 };
}

function previewSwitch(info: ControlInfo, width: number): Preview {
  const track = rectNode("Track", 0, 4, 36, 20, { fill: "#C6CBD4", radius: 10 });
  track.children.push(createNode("ellipse", { name: "Knob", x: 18, y: 2, w: 16, h: 16, fill: "#FFFFFF", radius: 0 }));
  return { children: [track, ...besideLabel(info, 44, width)], height: 24 };
}

function previewSlider(info: ControlInfo, width: number): Preview {
  const { children, top } = drawLabel(info, width);
  children.push(
    rectNode("Rail", 0, top + 18, width, 4, { fill: "#DDE1E8", radius: 2 }),
    createNode("ellipse", { name: "Knob", x: Math.round(width * 0.45), y: top + 10, w: 20, h: 20, fill: "#4F6BF0", radius: 0 }),
    textNode("Value", info.hint || "50", width - 40, top + 12, 40, 16, { fontSize: 12, textColor: LABEL_COLOR, align: "right" }),
  );
  return { children, height: top + 36 };
}

function previewRadios(info: ControlInfo, width: number): Preview {
  const { children, top } = drawLabel(info, width);
  const choices = info.choices.length > 0 ? info.choices.slice(0, 4) : ["Option A", "Option B"];
  for (const [index, choice] of choices.entries()) {
    const y = top + index * 22;
    children.push(
      createNode("ellipse", { name: "Radio", x: 1, y: y + 3, w: 14, h: 14, fill: "#FFFFFF", radius: 0, border: { color: "#9AA3B2", width: 1.5 } }),
      textNode("Option", choice, 24, y + 1, width - 24, 18, { fontSize: 13 }),
    );
  }
  return { children, height: top + choices.length * 22 };
}

const previewNested =
  (hint: string) =>
  (info: ControlInfo, width: number): Preview => {
    const { children, top } = drawLabel(info, width);
    const input = rectNode("Input", 0, top, width, 44, FIELD_LOOK);
    input.children.push(textNode("Hint", hint, 12, 12, width - 24, 18, { fontSize: 13, textColor: HINT_COLOR }));
    return { children: [...children, input], height: top + 44 };
  };

const GLYPHS: Partial<Record<ControlKind, string>> = { select: "▾", autocomplete: "▾", date: "▦" };

/** The hint of a field. Of a list of choices it shows those that fit on its line. */
function drawHint(info: ControlInfo, width: number): DesignNode {
  const node = textNode("Hint", info.hint, 12, 11, width, 18, { fontSize: 13, textColor: HINT_COLOR });
  const choices = info.hint.split(CHOICE_SEPARATOR);
  while (choices.length > 1 && estimateLines(node, width) > 1) {
    choices.pop();
    node.text = [...choices, "…"].join(CHOICE_SEPARATOR);
  }
  return node;
}

function previewInput(info: ControlInfo, width: number): Preview {
  const { children, top } = drawLabel(info, width);
  const glyph = GLYPHS[info.kind];
  const height = info.kind === "textarea" ? 76 : 40;
  const input = rectNode("Input", 0, top, width, height, FIELD_LOOK);
  if (info.hint) input.children.push(drawHint(info, width - (glyph ? 48 : 24)));
  if (glyph) input.children.push(textNode("Glyph", glyph, width - 28, 11, 16, 18, { fontSize: 13, textColor: "#6B7280", align: "right" }));
  return { children: [...children, input], height: top + height };
}

/** The kinds that look different from a field to type in. */
const PREVIEWS: Partial<Record<ControlKind, (info: ControlInfo, width: number) => Preview>> = {
  checkbox: previewCheckbox,
  switch: previewSwitch,
  slider: previewSlider,
  radio: previewRadios,
  array: previewNested("list of items"),
  object: previewNested("nested object"),
};

/** Rebuilds a control's decorative children and size from its metadata. */
export function refreshControlNode(node: DesignNode, dataSchema?: unknown, messages?: Messages): void {
  if (node.jsonforms?.type !== "Control") return;
  if (isFormControl(node)) {
    drawFormControl(node, node.w, { dataSchema, messages });
    return;
  }
  const info = controlInfo(node.jsonforms, dataSchema, messages);
  const width = WIDTHS[info.kind] ?? DEFAULT_WIDTH;
  const { children, height } = (PREVIEWS[info.kind] ?? previewInput)(info, width);
  const hasHelp = Boolean(info.description) && info.kind !== "checkbox" && info.kind !== "switch";
  if (hasHelp) children.push(textNode("Help", info.description, 0, height + 3, width, 14, { fontSize: 11, textColor: "#6E7680" }));
  node.w = width;
  node.h = Math.max(24, height + (hasHelp ? 17 : 0));
  node.children = children;
}
