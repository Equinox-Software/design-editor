// Which kind of control a UI schema element becomes, and the texts of a form.

import type { DesignDoc, DesignNode, JsonFormsElement } from "../design/model.ts";
import { choicesOf, humanize, isObject, scopeInfo, scopeTail } from "./schema.ts";

export type ControlKind =
  "text" | "textarea" | "number" | "select" | "autocomplete" | "date" | "checkbox" | "switch" | "slider" | "radio" | "array" | "object" | "unknown";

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

/** Between the choices of a field in its hint. */
export const CHOICE_SEPARATOR = " · ";

export type Messages = Record<string, string>;

/** Replaces `${key}` by its text; keys without one stay readable. */
export function translate(text: string, messages: Messages = {}): string {
  return text.replace(/\$\{([^}]+)\}/g, (_all, key: string) => messages[key] ?? humanize(key.slice(key.lastIndexOf(".") + 1)));
}

export interface FormContext {
  dataSchema?: unknown;
  messages?: Messages;
  /** Values are only shown, as everywhere in a server-driven module except its searches. */
  isReadonly?: boolean;
}

/** The data schema and texts that apply to a layer: those of the form it is in, else the document's. */
export function formContext(doc: DesignDoc, id: string): FormContext {
  const visit = (nodes: DesignNode[], schema: unknown, isReadonly: boolean): FormContext | null => {
    for (const node of nodes) {
      const own = node.formSchema ?? schema;
      const isShownOnly = isReadonly && node.jsonforms?.options?.variant !== "search";
      if (node.id === id) return { dataSchema: own, isReadonly: isShownOnly };
      const below = visit(node.children, own, isShownOnly);
      if (below) return below;
    }
    return null;
  };
  return { ...visit(doc.root, doc.jsonforms?.dataSchema, doc.jsonforms?.module !== undefined), messages: doc.jsonforms?.messages };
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
          ? choices.slice(0, 3).join(CHOICE_SEPARATOR)
          : kind === "date"
            ? format === "date-time"
              ? "YYYY-MM-DD HH:mm"
              : format === "time"
                ? "HH:mm"
                : "YYYY-MM-DD"
            : kind === "slider"
              ? `${Number(schema?.minimum ?? 0)} - ${Number(schema?.maximum ?? 100)}`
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
    type: [...LAYOUT_TYPES, "Control", "Label", "Button", "Icon", "Image"].map((label) => ({ label })),
    scope: scopes,
    effect: ["SHOW", "HIDE", "ENABLE", "DISABLE"].map((label) => ({ label })),
  };
}

export const LAYOUT_TYPES = new Set(["VerticalLayout", "HorizontalLayout", "Group", "Categorization", "Category", "Modal"]);

/** Unbound layers that hold the elements of a dialog or a page beside its decoration. */
export const CONTENT_LAYERS = { dialog: "Dialog", page: "Content" };

/** The layer the elements of a layout are in, mostly the layout itself. */
export const contentOf = (node: DesignNode): DesignNode =>
  node.children.find((child) => !child.jsonforms && Object.values(CONTENT_LAYERS).includes(child.name)) ?? node;

/** Whether the element is a page of a server-driven module. */
export const isModulePage = (element: JsonFormsElement | undefined): boolean => element?.type === "Category" && typeof element.options?.route === "string";

/** Layout-like elements carry their children in `elements`. */
export function isLayoutElement(element: JsonFormsElement): boolean {
  if (element.type === "Control" || element.type === "Label") return false;
  return LAYOUT_TYPES.has(element.type) || /(Layout|Group)$/.test(element.type);
}

/** Whether the layer is a whole element of a form, whose own layers only draw it. */
export const isFormField = ({ jsonforms }: DesignNode): boolean => jsonforms !== undefined && !isLayoutElement(jsonforms);

export function readElements(element: JsonFormsElement): JsonFormsElement[] {
  const elements = element.elements;
  if (!Array.isArray(elements)) return [];
  return elements.filter((child): child is JsonFormsElement => isObject(child) && typeof child.type === "string");
}

/**
 * The element without its `elements`: the visual tree holds the children.
 * An empty list marks their place when other keys follow.
 */
export function stripElements(element: JsonFormsElement): JsonFormsElement {
  if ("elements" in element && Object.keys(element).at(-1) !== "elements") return { ...element, elements: [] };
  const { elements: _elements, ...meta } = element;
  return meta;
}
