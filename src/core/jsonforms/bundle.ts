// Reads and writes the schemas and bundles of forms.

import type { DesignDoc, JsonFormsElement } from "../design/model.ts";
import { LAYOUT_TYPES, type Messages } from "./controls.ts";
import { boundElements } from "./nodes.ts";
import { isObject } from "./schema.ts";
import { isUiModule, modulePages } from "./ui-module.ts";

/**
 * The ui schema the design stands for. Unbound layers are decoration and are
 * skipped; several bound roots are wrapped in a VerticalLayout.
 * Returns null when no layer is bound. A server-driven module consists of its
 * pages only; other screens beside them are left out.
 */
export function exportJsonForms(doc: DesignDoc): JsonFormsElement | null {
  const pages = modulePages(doc);
  if (pages) return { ...doc.jsonforms!.module!.navigation, elements: pages.flatMap(boundElements) };
  const elements = doc.root.flatMap(boundElements);
  if (elements.length === 0) return null;
  if (elements.length === 1) return elements[0];
  return { type: "VerticalLayout", elements };
}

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
  /** Only server-driven modules have one. */
  formatVersion?: number;
  /** Only for a module file with keys that Slate does not know, or in an order of its own. */
  envelope?: Record<string, unknown>;
}

/** A server-driven module the way its service publishes it. */
export interface UiModuleFile {
  formatVersion: number;
  schema: unknown;
  uischema: JsonFormsElement;
  messages?: Messages;
  [key: string]: unknown;
}

const MODULE_KEYS = ["formatVersion", "schema", "uischema", "messages"];
const OTHER_NAMES: Record<string, string> = { uiSchema: "uischema", ui: "uischema", dataSchema: "schema", data: "schema" };

/** What the design does not hold of a module file; undefined when Slate would write the same keys anyway. */
function envelopeOf(file: Record<string, unknown>): Record<string, unknown> | undefined {
  const envelope: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(file)) {
    const key = OTHER_NAMES[name] ?? name;
    envelope[key] = MODULE_KEYS.includes(key) ? null : value;
  }
  const hasMessages = isObject(file.messages) && Object.keys(file.messages).length > 0;
  const written = MODULE_KEYS.filter((key) => key !== "messages" || hasMessages);
  return Object.keys(envelope).join() === written.join() ? undefined : envelope;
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
  if (typeof value.formatVersion === "number") bundle.formatVersion = value.formatVersion;
  if (isObject(value.messages)) {
    const messages: Messages = {};
    for (const [key, text] of Object.entries(value.messages)) if (typeof text === "string") messages[key] = text;
    if (Object.keys(messages).length > 0) bundle.messages = messages;
  }
  const envelope = isUiModule(bundle.uiSchema) ? envelopeOf(value) : undefined;
  if (envelope) bundle.envelope = envelope;
  return bundle;
}

/**
 * The complete form for a file: the exported ui schema plus the data schema
 * kept on the document, or the module it is. Null when nothing is bound, like exportJsonForms.
 */
export function exportJsonFormsBundle(doc: DesignDoc): JsonFormsBundle | UiModuleFile | null {
  const uiSchema = exportJsonForms(doc);
  if (!uiSchema) return null;
  const { dataSchema, messages, module } = doc.jsonforms ?? {};
  const texts = messages && Object.keys(messages).length > 0 ? { messages } : {};
  if (module) {
    const { envelope = {}, formatVersion } = module;
    const emptyTexts = "messages" in envelope ? { messages: {} } : {};
    return { ...envelope, formatVersion, schema: dataSchema ?? {}, uischema: uiSchema, ...emptyTexts, ...texts };
  }
  return { uiSchema, ...(dataSchema === undefined ? {} : { dataSchema }), ...texts };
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
