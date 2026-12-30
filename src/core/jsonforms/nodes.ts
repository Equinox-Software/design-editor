// Draws a form as layers, and keeps them in step with their schema.

import { createDoc, createNode, type DesignDoc, type DesignNode, type JsonFormsElement } from "../design/model.ts";
import { drawFormControl, isFormControl } from "./form-layout.ts";
import {
  controlInfo,
  type ControlKind,
  formContext,
  isLayoutElement,
  isModulePage,
  type Messages,
  readElements,
  stripElements,
  translate,
} from "./controls.ts";
import { isObject } from "./schema.ts";
import { importUiModule, isUiModule } from "./ui-module.ts";
import { wrapLines } from "../geometry/row-wrapping.ts";
import { findParent } from "../design/tree.ts";

function textNode(name: string, text: string, x: number, y: number, w: number, h: number, style: Partial<DesignNode> = {}): DesignNode {
  return createNode("text", { name, text, x, y, w, h, fill: "none", ...style });
}

function rectNode(name: string, x: number, y: number, w: number, h: number, style: Partial<DesignNode> = {}): DesignNode {
  return createNode("rect", { name, x, y, w, h, ...style });
}

function controlWidth(kind: ControlKind): number {
  if (kind === "textarea") return 280;
  if (kind === "checkbox" || kind === "switch") return 210;
  if (kind === "radio") return 240;
  if (kind === "slider") return 260;
  return 240;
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

/** Rebuilds a control's decorative children and size from its metadata. */
export function refreshControlNode(node: DesignNode, dataSchema?: unknown, messages?: Messages): void {
  if (node.jsonforms?.type !== "Control") return;
  if (isFormControl(node)) {
    drawFormControl(node, node.w, { dataSchema, messages });
    return;
  }
  const info = controlInfo(node.jsonforms, dataSchema, messages);
  const children: DesignNode[] = [];
  const width = controlWidth(info.kind);
  let height: number;

  const labelRow = (y: number): number => {
    if (!info.label) return y;
    children.push(textNode("Label", info.label, 0, y, width, 16, { fontSize: 12, fontWeight: 500, textColor: "#5B6472" }));
    return y + 16 + 6;
  };

  if (info.kind === "checkbox" || info.kind === "switch") {
    const y = 3;
    if (info.kind === "checkbox") {
      children.push(rectNode("Box", 0, y, 18, 18, { fill: "#FFFFFF", radius: 4, border: { color: "#9AA3B2", width: 1 } }));
    } else {
      const track = rectNode("Track", 0, y + 1, 36, 20, { fill: "#C6CBD4", radius: 10 });
      track.children.push(createNode("ellipse", { name: "Knob", x: 18, y: 2, w: 16, h: 16, fill: "#FFFFFF", radius: 0 }));
      children.push(track);
    }
    if (info.label) {
      children.push(textNode("Label", info.label, info.kind === "switch" ? 44 : 26, y + 1, width - (info.kind === "switch" ? 44 : 26), 18, { fontSize: 13 }));
    }
    height = 24;
  } else if (info.kind === "slider") {
    const y = labelRow(0);
    children.push(rectNode("Rail", 0, y + 18, width, 4, { fill: "#DDE1E8", radius: 2 }));
    children.push(createNode("ellipse", { name: "Knob", x: Math.round(width * 0.45), y: y + 10, w: 20, h: 20, fill: "#4F6BF0", radius: 0 }));
    children.push(textNode("Value", info.hint || "50", width - 40, y + 12, 40, 16, { fontSize: 12, textColor: "#5B6472", align: "right" }));
    height = y + 36;
  } else if (info.kind === "radio") {
    let y = labelRow(0);
    const shown = info.choices.slice(0, 4);
    const choices = shown.length > 0 ? shown : ["Option A", "Option B"];
    for (const choice of choices) {
      children.push(
        createNode("ellipse", { name: "Radio", x: 1, y: y + 3, w: 14, h: 14, fill: "#FFFFFF", radius: 0, border: { color: "#9AA3B2", width: 1.5 } }),
      );
      children.push(textNode("Option", choice, 24, y + 1, width - 24, 18, { fontSize: 13 }));
      y += 22;
    }
    height = y;
  } else if (info.kind === "array" || info.kind === "object") {
    const y = labelRow(0);
    const input = rectNode("Input", 0, y, width, 44, { fill: "#FFFFFF", radius: 8, border: { color: "#C6CBD4", width: 1 } });
    input.children.push(
      textNode("Hint", info.kind === "array" ? "list of items" : "nested object", 12, 12, width - 24, 18, { fontSize: 13, textColor: "#98A1AE" }),
    );
    children.push(input);
    height = y + 44;
  } else {
    const y = labelRow(0);
    const inputHeight = info.kind === "textarea" ? 76 : 40;
    const glyph = info.kind === "select" || info.kind === "autocomplete" ? "▾" : info.kind === "date" ? "▦" : "";
    const input = rectNode("Input", 0, y, width, inputHeight, { fill: "#FFFFFF", radius: 8, border: { color: "#C6CBD4", width: 1 } });
    if (info.hint) {
      input.children.push(textNode("Hint", info.hint, 12, 11, width - (glyph ? 48 : 24), 18, { fontSize: 13, textColor: "#98A1AE" }));
    }
    if (glyph) {
      input.children.push(textNode("Glyph", glyph, width - 28, 11, 16, 18, { fontSize: 13, textColor: "#6B7280", align: "right" }));
    }
    children.push(input);
    height = y + inputHeight;
  }

  if (info.description && info.kind !== "checkbox" && info.kind !== "switch") {
    children.push(textNode("Help", info.description, 0, height + 3, width, 14, { fontSize: 11, textColor: "#8A93A0" }));
    height += 17;
  }

  node.w = width;
  node.h = Math.max(24, height);
  node.children = children;
}

function stackSize(node: DesignNode): void {
  const children = node.children.filter((child) => child.visible);
  if (!node.stack || children.length === 0) return;
  const { dir, gap, pad, wrap } = node.stack;
  if (dir === "column") {
    node.w = Math.max(...children.map((child) => child.w)) + pad * 2;
    node.h = children.reduce((sum, child) => sum + child.h, 0) + gap * (children.length - 1) + pad * 2;
  } else if (wrap) {
    const lines = wrapLines(children, node.w - pad * 2, gap);
    node.h = lines.reduce((sum, line) => sum + Math.max(...line.map((child) => child.h)), 0) + gap * (lines.length - 1) + pad * 2;
  } else {
    node.w = children.reduce((sum, child) => sum + child.w, 0) + gap * (children.length - 1) + pad * 2;
    node.h = Math.max(...children.map((child) => child.h)) + pad * 2;
  }
}

/** Sizes a stack frame from its children (bottom-up). */
export function sizeStack(node: DesignNode): void {
  for (const child of node.children) sizeStack(child);
  stackSize(node);
}

/** Recomputes the node's stack ancestors after its content changed. */
export function resizeAncestors(doc: DesignDoc, id: string): void {
  const chain: DesignNode[] = [];
  const find = (nodes: DesignNode[], path: DesignNode[]): boolean => {
    for (const node of nodes) {
      const next = [...path, node];
      if (node.id === id) {
        chain.push(...next);
        return true;
      }
      if (find(node.children, next)) return true;
    }
    return false;
  };
  if (!find(doc.root, [])) return;
  for (const node of chain.toReversed()) stackSize(node);
}

/** Creates the layer for one ui schema element - what a palette button adds. */
export function createElementNode(element: JsonFormsElement, dataSchema?: unknown): DesignNode {
  return buildNode(element, dataSchema);
}

function createControlNode(element: JsonFormsElement, dataSchema?: unknown, messages?: Messages): DesignNode {
  const meta = stripElements(element);
  const node = createNode("frame", {
    name: controlInfo(meta, dataSchema, messages).label || "Control",
    x: 0,
    y: 0,
    fill: "none",
    radius: 0,
    jsonforms: meta,
  });
  refreshControlNode(node, dataSchema, messages);
  return node;
}

function createLabelNode(element: JsonFormsElement, messages?: Messages): DesignNode {
  const text = typeof element.text === "string" ? translate(element.text, messages) : "Label";
  const node = textNode(text, text, 0, 0, 240, 20, { fontSize: 13, fontWeight: 500 });
  node.jsonforms = stripElements(element);
  return node;
}

function createLayoutNode(element: JsonFormsElement, dataSchema?: unknown, messages?: Messages): DesignNode {
  const meta = stripElements(element);
  const type = element.type;
  const label = typeof element.label === "string" ? translate(element.label, messages) : "";
  const node = createNode("frame", {
    name: label || type,
    x: 0,
    y: 0,
    radius: type === "Group" || type === "Category" ? 12 : 0,
    fill: type === "Group" || type === "Category" ? "#FFFFFF" : "none",
    border: type === "Group" || type === "Category" ? { color: "#E1E5EA", width: 1 } : null,
    stack: {
      dir: type === "HorizontalLayout" ? "row" : "column",
      gap: type === "HorizontalLayout" ? 12 : 12,
      pad: type === "Group" || type === "Category" ? 16 : 8,
    },
    jsonforms: meta,
  });

  refreshLabelNode(node, messages);
  for (const child of readElements(element)) node.children.push(buildNode(child, dataSchema, messages));
  sizeStack(node);
  return node;
}

/** A custom renderer (button, stepper, ...): a small box naming its type. */
function createCustomNode(element: JsonFormsElement): DesignNode {
  const node = createNode("frame", {
    name: element.type,
    x: 0,
    y: 0,
    w: 240,
    h: 44,
    fill: "#FFFFFF",
    radius: 8,
    border: { color: "#C6CBD4", width: 1 },
    jsonforms: stripElements(element),
  });
  node.children.push(textNode("Type", element.type, 12, 13, 216, 18, { fontSize: 12, textColor: "#5B6472" }));
  return node;
}

function buildNode(element: JsonFormsElement, dataSchema?: unknown, messages?: Messages): DesignNode {
  if (element.type === "Control") return createControlNode(element, dataSchema, messages);
  if (element.type === "Label") return createLabelNode(element, messages);
  if (isLayoutElement(element) || readElements(element).length > 0) return createLayoutNode(element, dataSchema, messages);
  return createCustomNode(element);
}

/**
 * Builds a design from a JSONForms ui schema (an element or an array of them).
 * The pages of a server-driven module become screens.
 * The data schema is kept on the document so controls can be previewed and
 * scopes checked later.
 */
export function importJsonForms(uiSchema: unknown, dataSchema?: unknown, name = "JSONForms", messages?: Messages, formatVersion?: number): DesignDoc {
  if (isUiModule(uiSchema)) return importUiModule(uiSchema, dataSchema, name, messages, formatVersion);
  const elements = (Array.isArray(uiSchema) ? uiSchema : [uiSchema]).filter(
    (element): element is JsonFormsElement => isObject(element) && typeof element.type === "string",
  );
  if (elements.length === 0) throw new Error("the ui schema has no elements");

  const doc = createDoc(name);
  const hasMessages = messages !== undefined && Object.keys(messages).length > 0;
  if (dataSchema !== undefined || hasMessages) {
    doc.jsonforms = {
      ...(dataSchema === undefined ? {} : { dataSchema }),
      ...(hasMessages ? { messages } : {}),
    };
  }
  const nodes = elements.map((element) => buildNode(element, dataSchema, messages));
  const root = nodes.length === 1 ? nodes[0] : createLayoutNode({ type: "VerticalLayout", elements }, dataSchema, messages);
  root.x = 64;
  root.y = 64;
  doc.root = [root];
  return doc;
}

// ------------------------------------------------------------ export: design -> ui schema

function elementFor(node: DesignNode): JsonFormsElement {
  const meta = node.jsonforms!;
  const elements = node.children.flatMap(boundElements);
  if (isLayoutElement(meta) || elements.length > 0) return { ...meta, elements };
  const { elements: _elements, ...own } = meta;
  return own;
}

export function boundElements(node: DesignNode): JsonFormsElement[] {
  if (node.jsonforms) return [elementFor(node)];
  return node.children.flatMap(boundElements);
}
