// Draws a form as layers, and keeps them in step with their schema.

import { createDoc, createNode, type DesignDoc, type DesignNode, type JsonFormsElement } from "../design/model.ts";
import { controlInfo, isLayoutElement, type Messages, readElements, stripElements, translate } from "./controls.ts";
import { isObject } from "./schema.ts";
import { importUiModule, isUiModule } from "./ui-module.ts";
import { wrapLines } from "../geometry/row-wrapping.ts";
import { refreshControlNode, textNode, refreshLabelNode } from "./control-preview.ts";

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
export function importJsonForms(
  uiSchema: unknown,
  dataSchema?: unknown,
  name = "JSONForms",
  messages?: Messages,
  formatVersion?: number,
  envelope?: Record<string, unknown>,
): DesignDoc {
  if (isUiModule(uiSchema)) return importUiModule(uiSchema, dataSchema, name, messages, formatVersion, envelope);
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
