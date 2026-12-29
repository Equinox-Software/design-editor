// JSONForms <-> Slate conversion. A JSONForms ui schema element is stored on
// the layer that stands for it; this module turns one into a visual design
// (with MUI-flavoured control previews) and back, and checks the result.
//
// Pure on purpose: no DOM access, so the editor, the tests and the layout MCP
// can all use it.

import { createDoc, createNode, type DesignDoc, type DesignNode, type JsonFormsElement } from "../core/model.ts";
import { wrapLines } from "../core/layout.ts";
import { drawFormControl, isFormControl } from "./form-layout.ts";

type JsonSchema = Record<string, unknown>;

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// ------------------------------------------------------------ schema access

function pointer(root: unknown, path: string): unknown {
  let current: unknown = root;
  for (const raw of path.split("/").slice(1)) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (Array.isArray(current)) current = current[Number(key)];
    else if (isObject(current)) current = current[key];
    else return undefined;
  }
  return current;
}

/** Follows local `$ref`s (#/$defs/...), guarding against cycles. */
function resolveRef(root: unknown, schema: unknown, seen = new Set<string>()): JsonSchema | undefined {
  let current = schema;
  while (isObject(current) && typeof current.$ref === "string" && current.$ref.startsWith("#")) {
    const ref = current.$ref;
    if (seen.has(ref)) return undefined;
    seen.add(ref);
    current = pointer(root, ref.slice(1));
  }
  return isObject(current) ? current : undefined;
}

export interface ScopeInfo {
  schema?: JsonSchema;
  /** Object schema that declares the scoped property (for `required`). */
  parent?: JsonSchema;
  /** Last pointer segment, e.g. "city" or "items". */
  key?: string;
}

/** Resolves a JSONForms scope ("#/properties/city") against a data schema. */
export function scopeInfo(dataSchema: unknown, scope: string | undefined): ScopeInfo {
  if (!scope || !scope.startsWith("#")) return {};
  const segments = scope
    .slice(1)
    .split("/")
    .filter((segment) => segment !== "")
    .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"));
  let current = resolveRef(dataSchema, dataSchema);
  let parent: JsonSchema | undefined;
  let key: string | undefined;

  for (let index = 0; index < segments.length; index += 1) {
    if (!current) return {};
    const segment = segments[index];
    if (segment === "properties") {
      const name = segments[index + 1];
      if (name === undefined) {
        parent = current;
        key = segment;
        current = undefined;
        break;
      }
      parent = current;
      key = name;
      const properties = isObject(current.properties) ? current.properties : undefined;
      current = resolveRef(dataSchema, properties?.[name]);
      index += 1;
    } else if (segment === "items") {
      parent = current;
      key = "items";
      current = resolveRef(dataSchema, current.items);
    } else {
      parent = current;
      key = segment;
      current = resolveRef(dataSchema, current[segment]);
    }
  }
  return { schema: current, parent, key };
}

export function resolveScope(dataSchema: unknown, scope: string | undefined): JsonSchema | undefined {
  return scopeInfo(dataSchema, scope).schema;
}

/** Every property scope in a data schema, for scope pickers. */
export function propertyScopes(schema: unknown, prefix = "#", seen = new Set<unknown>(), root: unknown = schema): string[] {
  const resolved = resolveRef(root, schema);
  if (!resolved || seen.has(resolved)) return [];
  // A copy per branch: the same $ref may appear in several places and must
  // still list its scopes under each of them (only a cycle stops the walk).
  const nextSeen = new Set(seen).add(resolved);
  const out: string[] = [];
  if (isObject(resolved.properties)) {
    for (const [name, child] of Object.entries(resolved.properties)) {
      const scope = `${prefix}/properties/${name}`;
      out.push(scope, ...propertyScopes(child, scope, nextSeen, root));
    }
  }
  if (resolved.items !== undefined) out.push(`${prefix}/items`, ...propertyScopes(resolved.items, `${prefix}/items`, nextSeen, root));
  return out;
}

function choicesOf(schema: JsonSchema | undefined): string[] {
  if (!schema) return [];
  if (Array.isArray(schema.enum)) return schema.enum.map((value) => String(value));
  const variants = Array.isArray(schema.oneOf) ? schema.oneOf : Array.isArray(schema.anyOf) ? schema.anyOf : [];
  return variants
    .map((variant) => {
      if (!isObject(variant)) return String(variant);
      if (typeof variant.title === "string") return variant.title;
      if (variant.const !== undefined) return String(variant.const);
      if (Array.isArray(variant.enum)) return String(variant.enum[0]);
      return "";
    })
    .filter((choice) => choice !== "");
}

/** "onlyOpen" -> "Only open", for controls without a title or label. */
export function humanize(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function scopeTail(scope: string | undefined): string {
  if (!scope) return "";
  const segments = scope.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  return humanize(last);
}

// ------------------------------------------------------------ control inference

export type ControlKind =
  | "text"
  | "textarea"
  | "number"
  | "select"
  | "autocomplete"
  | "date"
  | "checkbox"
  | "switch"
  | "slider"
  | "radio"
  | "array"
  | "object"
  | "unknown";

export interface ControlInfo {
  kind: ControlKind;
  /** MUI component the JSONForms material renderers would use. */
  mui: string;
  label: string;
  /** Placeholder / example text shown inside the control. */
  hint: string;
  description: string;
  required: boolean;
  choices: string[];
}

const MUI_COMPONENT: Record<ControlKind, string> = {
  text: "MuiTextField",
  textarea: "MuiTextField (multiline)",
  number: "MuiTextField (number)",
  select: "MuiSelect",
  autocomplete: "MuiAutocomplete",
  date: "MuiDatePicker",
  checkbox: "MuiCheckbox",
  switch: "MuiSwitch",
  slider: "MuiSlider",
  radio: "MuiRadioGroup",
  array: "MuiListWithDetail",
  object: "MuiGroup",
  unknown: "MuiTextField",
};

export type Messages = Record<string, string>;

/** Replaces `${key}` by its text; keys without one stay readable. */
export function translate(text: string, messages: Messages = {}): string {
  return text.replace(/\$\{([^}]+)\}/g, (_all, key: string) => messages[key] ?? humanize(key.slice(key.lastIndexOf(".") + 1)));
}

export interface FormContext {
  dataSchema?: unknown;
  messages?: Messages;
}

/** The data schema and texts that apply to a layer: those of the form it is in, else the document's. */
export function formContext(doc: DesignDoc, id: string): FormContext {
  const visit = (nodes: DesignNode[], schema: unknown): { schema: unknown } | null => {
    for (const node of nodes) {
      const own = node.formSchema ?? schema;
      if (node.id === id) return { schema: own };
      const below = visit(node.children, own);
      if (below) return below;
    }
    return null;
  };
  return { dataSchema: visit(doc.root, doc.jsonforms?.dataSchema)?.schema, messages: doc.jsonforms?.messages };
}

/**
 * What a Control will look like under JSONForms' MUI renderer set, based on
 * its options and on the data schema it points at. The mapping follows the
 * renderers' testers: enums become selects, booleans checkboxes, date formats
 * date pickers, and `options.slider/toggle/multi/format` switch the rest.
 */
export function controlInfo(control: JsonFormsElement, dataSchema?: unknown, messages?: Messages): ControlInfo {
  const scope = typeof control.scope === "string" ? control.scope : undefined;
  const { schema, parent, key } = scopeInfo(dataSchema, scope);
  const options = isObject(control.options) ? control.options : {};
  const choices = choicesOf(schema);
  const type = typeof schema?.type === "string" ? schema.type : undefined;
  const format = typeof schema?.format === "string" ? schema.format : undefined;
  const required = Boolean(parent && Array.isArray(parent.required) && key && parent.required.includes(key));

  let kind: ControlKind = "text";
  if (options.format === "radio") kind = "radio";
  else if (options.slider === true) kind = "slider";
  else if (options.toggle === true) kind = "switch";
  else if (options.multi === true) kind = "textarea";
  else if (type === "boolean") kind = "checkbox";
  // Choices a form looks up from a service are named by a hyper-schema link.
  else if (options.autocomplete === true || (schema?.links !== undefined && type !== "array" && type !== "object")) kind = "autocomplete";
  else if (choices.length > 0) kind = "select";
  else if (type === "number" || type === "integer") kind = "number";
  else if (type === "string" && (format === "date" || format === "date-time" || format === "time")) kind = "date";
  else if (type === "array") {
    const items = isObject(schema?.items) ? schema.items : undefined;
    kind = choicesOf(items).length > 0 ? "autocomplete" : "array";
  } else if (type === "object") kind = "object";

  const label =
    control.label === false
      ? ""
      : typeof control.label === "string"
        ? translate(control.label, messages)
        : typeof schema?.title === "string"
          ? translate(schema.title, messages)
          : scopeTail(scope);

  const hint =
    typeof options.placeholder === "string"
      ? options.placeholder
      : schema?.default !== undefined
        ? String(schema.default)
        : kind === "select" || kind === "autocomplete"
          ? choices.slice(0, 3).join(" · ")
          : kind === "date"
            ? format === "date-time"
              ? "YYYY-MM-DD HH:mm"
              : format === "time"
                ? "HH:mm"
                : "YYYY-MM-DD"
            : kind === "slider"
              ? `${schema?.minimum ?? 0} - ${schema?.maximum ?? 100}`
              : "";

  return {
    kind,
    mui: kind === "autocomplete" && type === "array" ? `${MUI_COMPONENT[kind]} (multiple)` : MUI_COMPONENT[kind],
    label,
    hint,
    description: typeof schema?.description === "string" ? schema.description : "",
    required,
    choices: choices.map((choice) => translate(choice, messages)),
  };
}

// ------------------------------------------------------------ element helpers

/** Values the code editor suggests in a data schema, by their key. */
export const DATA_SCHEMA_VALUES = {
  type: ["object", "string", "number", "integer", "boolean", "array", "null"].map((label) => ({ label })),
  format: ["date", "date-time", "time", "email", "uri", "uuid"].map((label) => ({ label })),
};

/** Values the code editor suggests in a ui schema: the element types and the scopes the data schema offers. */
export function uiSchemaValues(dataSchema: string): Record<string, Array<{ label: string; hint?: string }>> {
  const scopes: Array<{ label: string; hint?: string }> = [];
  const visit = (schema: unknown, path: string, depth: number): void => {
    const { properties } = (schema ?? {}) as { properties?: Record<string, { type?: unknown }> };
    if (!properties || typeof properties !== "object" || depth > 6) return;
    for (const [name, property] of Object.entries(properties)) {
      const label = `${path}/properties/${name.replaceAll("~", "~0").replaceAll("/", "~1")}`;
      scopes.push({ label, hint: typeof property?.type === "string" ? property.type : undefined });
      visit(property, label, depth + 1);
    }
  };
  try {
    visit(JSON.parse(dataSchema), "#", 0);
  } catch {
    // While the data schema is being written there are no scopes to offer.
  }
  return {
    type: [...LAYOUT_TYPES, "Control", "Label"].map((label) => ({ label })),
    scope: scopes,
    effect: ["SHOW", "HIDE", "ENABLE", "DISABLE"].map((label) => ({ label })),
  };
}

const LAYOUT_TYPES = new Set(["VerticalLayout", "HorizontalLayout", "Group", "Categorization", "Category"]);

/** Layout-like elements carry their children in `elements`. */
export function isLayoutElement(element: JsonFormsElement): boolean {
  if (element.type === "Control" || element.type === "Label") return false;
  return LAYOUT_TYPES.has(element.type) || /(Layout|Group)$/.test(element.type);
}

export function readElements(element: JsonFormsElement): JsonFormsElement[] {
  const elements = element.elements;
  if (!Array.isArray(elements)) return [];
  return elements.filter((child): child is JsonFormsElement => isObject(child) && typeof child.type === "string");
}

/** The element without its `elements`: the visual tree holds the children. */
export function stripElements(element: JsonFormsElement): JsonFormsElement {
  const { elements: _elements, ...meta } = element as JsonFormsElement & { elements?: unknown };
  return meta;
}

// ------------------------------------------------------------ import: ui schema -> design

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

/** Keeps a Group/Category's decorative label in sync with its metadata. */
export function refreshLabelNode(node: DesignNode, messages?: Messages): void {
  if (!node.jsonforms || !hasLabelNode(node.jsonforms.type)) return;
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
    let y = labelRow(0);
    children.push(rectNode("Rail", 0, y + 18, width, 4, { fill: "#DDE1E8", radius: 2 }));
    children.push(createNode("ellipse", { name: "Knob", x: Math.round(width * 0.45), y: y + 10, w: 20, h: 20, fill: "#4F6BF0", radius: 0 }));
    children.push(textNode("Value", info.hint || "50", width - 40, y + 12, 40, 16, { fontSize: 12, textColor: "#5B6472", align: "right" }));
    height = y + 36;
  } else if (info.kind === "radio") {
    let y = labelRow(0);
    const shown = info.choices.slice(0, 4);
    const choices = shown.length > 0 ? shown : ["Option A", "Option B"];
    for (const choice of choices) {
      children.push(createNode("ellipse", { name: "Radio", x: 1, y: y + 3, w: 14, h: 14, fill: "#FFFFFF", radius: 0, border: { color: "#9AA3B2", width: 1.5 } }));
      children.push(textNode("Option", choice, 24, y + 1, width - 24, 18, { fontSize: 13 }));
      y += 22;
    }
    height = y;
  } else if (info.kind === "array" || info.kind === "object") {
    let y = labelRow(0);
    const input = rectNode("Input", 0, y, width, 44, { fill: "#FFFFFF", radius: 8, border: { color: "#C6CBD4", width: 1 } });
    input.children.push(textNode("Hint", info.kind === "array" ? "list of items" : "nested object", 12, 12, width - 24, 18, { fontSize: 13, textColor: "#98A1AE" }));
    children.push(input);
    height = y + 44;
  } else {
    let y = labelRow(0);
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
 * The data schema is kept on the document so controls can be previewed and
 * scopes checked later.
 */
export function importJsonForms(uiSchema: unknown, dataSchema?: unknown, name = "JSONForms", messages?: Messages): DesignDoc {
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
  if (!isLayoutElement(meta)) return { ...meta };
  return { ...meta, elements: node.children.flatMap(boundElements) };
}

function boundElements(node: DesignNode): JsonFormsElement[] {
  if (node.jsonforms) return [elementFor(node)];
  return node.children.flatMap(boundElements);
}

/**
 * The ui schema the design stands for. Unbound layers are decoration and are
 * skipped; several bound roots are wrapped in a VerticalLayout.
 * Returns null when no layer is bound.
 */
export function exportJsonForms(doc: DesignDoc): JsonFormsElement | null {
  const elements = doc.root.flatMap(boundElements);
  if (elements.length === 0) return null;
  if (elements.length === 1) return elements[0];
  return { type: "VerticalLayout", elements };
}

// ------------------------------------------------------------ validation

export interface JsonFormsIssue {
  severity: "error" | "warning";
  message: string;
  /** Where in the form, e.g. "Search places / City". */
  path: string;
}

function requiredScopes(schema: unknown, prefix = "#", seen = new Set<unknown>(), root: unknown = schema): string[] {
  const resolved = resolveRef(root, schema);
  if (!resolved || seen.has(resolved)) return [];
  const nextSeen = new Set(seen).add(resolved);
  const out: string[] = [];
  const required = Array.isArray(resolved.required) ? resolved.required : [];
  const properties = isObject(resolved.properties) ? resolved.properties : {};
  for (const [name, child] of Object.entries(properties)) {
    const scope = `${prefix}/properties/${name}`;
    if (required.includes(name)) out.push(scope);
    out.push(...requiredScopes(child, scope, nextSeen, root));
  }
  if (resolved.items !== undefined) out.push(...requiredScopes(resolved.items, `${prefix}/items`, nextSeen, root));
  return out;
}

/**
 * Checks a ui schema (and, when given, the data schema): unresolvable scopes,
 * duplicate controls, required properties nobody renders, empty layouts,
 * bad Categorization children and unlabelled groups.
 */
export function jsonformsIssues(uiSchema: JsonFormsElement | null, dataSchema?: unknown): JsonFormsIssue[] {
  const issues: JsonFormsIssue[] = [];
  if (!uiSchema) {
    issues.push({ severity: "error", message: "Nothing is bound to JSONForms yet - bind a layer or import a ui schema.", path: "" });
    return issues;
  }

  const places = new Map<string, string[]>();
  const covered = new Set<string>();

  const visit = (element: JsonFormsElement, path: string): void => {
    const here = path ? `${path} / ${element.label || element.type}` : element.label || element.type;

    if (element.type === "Control") {
      if (!element.scope) {
        issues.push({ severity: "error", message: "Control has no scope", path: here });
      } else {
        const list = places.get(element.scope) ?? [];
        list.push(here);
        places.set(element.scope, list);
        covered.add(element.scope);
        if (dataSchema !== undefined && !resolveScope(dataSchema, element.scope)) {
          issues.push({ severity: "error", message: `Scope ${element.scope} does not exist in the data schema`, path: here });
        }
      }
    }

    if (element.rule) {
      const scope = element.rule.condition?.scope;
      if (!scope) issues.push({ severity: "warning", message: "Rule has no condition scope", path: here });
      else if (dataSchema !== undefined && !resolveScope(dataSchema, scope)) {
        issues.push({ severity: "warning", message: `Rule condition ${scope} does not exist in the data schema`, path: here });
      }
    }

    const children = readElements(element);
    if (isLayoutElement(element)) {
      if (children.length === 0) issues.push({ severity: "warning", message: `${element.type} has no elements`, path: here });
      if ((element.type === "Group" || element.type === "Category") && !element.label) {
        issues.push({ severity: "warning", message: `${element.type} has no label`, path: here });
      }
      if (element.type === "Categorization") {
        for (const child of children) {
          if (child.type !== "Category") {
            issues.push({ severity: "error", message: `Categorization children must be Category, found ${child.type}`, path: here });
          }
        }
      }
      for (const child of children) visit(child, here);
    } else if (children.length > 0) {
      issues.push({ severity: "warning", message: `${element.type} has nested elements - JSONForms does not render them`, path: here });
    }
  };

  visit(uiSchema, "");

  for (const [scope, list] of places) {
    if (list.length > 1) issues.push({ severity: "warning", message: `Scope ${scope} is bound ${list.length} times`, path: list.join(", ") });
  }

  if (dataSchema !== undefined) {
    for (const scope of requiredScopes(dataSchema)) {
      if (!covered.has(scope)) issues.push({ severity: "warning", message: `Required property ${scope} has no control`, path: "" });
    }
  }

  return issues;
}

// ------------------------------------------------------------ parsing

function toUiSchema(value: unknown): JsonFormsElement {
  if (Array.isArray(value)) {
    if (value.length === 0) throw new Error("the ui schema array is empty");
    return { type: "VerticalLayout", elements: value };
  }
  if (!isObject(value) || typeof value.type !== "string") {
    throw new Error('the ui schema needs a string "type", e.g. {"type": "VerticalLayout", "elements": []}');
  }
  return value as JsonFormsElement;
}

/** Parses a pasted ui schema: one element or an array (wrapped in a VerticalLayout). */
export function parseUiSchema(text: string): JsonFormsElement {
  return toUiSchema(JSON.parse(text) as unknown);
}

/** Whether a JSON value looks like a JSONForms ui schema (or an array of elements). */
export function looksLikeUiSchema(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0 && value.every((entry) => isObject(entry) && typeof entry.type === "string");
  if (!isObject(value)) return false;
  if (Array.isArray(value.elements)) return true;
  if (typeof value.type !== "string") return false;
  return LAYOUT_TYPES.has(value.type) || value.type === "Control" || value.type === "Label" || value.type.endsWith("Layout");
}

export interface JsonFormsBundle {
  uiSchema: JsonFormsElement;
  dataSchema?: unknown;
  messages?: Messages;
}

/**
 * Reads an opened JSON file: a bare ui schema, or a bundle with
 * `uiSchema`/`uischema`/`ui` and `dataSchema`/`schema`/`data`.
 */
export function readJsonFormsBundle(value: unknown): JsonFormsBundle | null {
  if (looksLikeUiSchema(value)) return { uiSchema: toUiSchema(value) };
  if (!isObject(value)) return null;
  const ui = value.uiSchema ?? value.uischema ?? value.ui;
  if (ui === undefined) return null;
  const bundle: JsonFormsBundle = {
    uiSchema: toUiSchema(ui),
    dataSchema: value.dataSchema ?? value.schema ?? value.data,
  };
  if (isObject(value.messages)) {
    const messages: Messages = {};
    for (const [key, text] of Object.entries(value.messages)) if (typeof text === "string") messages[key] = text;
    if (Object.keys(messages).length > 0) bundle.messages = messages;
  }
  return bundle;
}

/**
 * The complete form for a file: the exported ui schema plus the data schema
 * kept on the document. Null when nothing is bound, like exportJsonForms.
 */
export function exportJsonFormsBundle(doc: DesignDoc): JsonFormsBundle | null {
  const uiSchema = exportJsonForms(doc);
  if (!uiSchema) return null;
  const dataSchema = doc.jsonforms?.dataSchema;
  const messages = doc.jsonforms?.messages;
  return {
    uiSchema,
    ...(dataSchema === undefined ? {} : { dataSchema }),
    ...(messages && Object.keys(messages).length > 0 ? { messages } : {}),
  };
}

/** Parses a data schema; empty text means "none". */
export function parseDataSchema(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const value: unknown = JSON.parse(trimmed);
  if (!isObject(value) && typeof value !== "boolean") {
    throw new Error("the data schema must be a JSON object (or true/false)");
  }
  return value;
}
