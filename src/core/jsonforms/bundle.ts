// Reads and writes schemas and bundles, and finds what keeps a form from working.

import type { DesignDoc, JsonFormsElement } from "../design/model.ts";
import { isLayoutElement, LAYOUT_TYPES, type Messages, readElements } from "./controls.ts";
import { boundElements } from "./nodes.ts";
import { moduleIssues } from "./module-checks.ts";
import { isObject, resolveRef, resolveScope } from "./schema.ts";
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

/** Whether a service delivers the resource of a scope, so nobody has to enter it. */
function isLoaded(dataSchema: unknown, scope: string): boolean {
  return resolveScope(dataSchema, scope.split("/").slice(0, 3).join("/"))?.links !== undefined;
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

  const places = new Map<string, { scope: string; paths: string[] }>();
  const covered = new Set<string>();

  const isModule = isUiModule(uiSchema);

  /** The fields of a module are entered in its searches, everywhere else it may show them repeatedly. */
  const visit = (element: JsonFormsElement, path: string, form: string | null): void => {
    const here = path ? `${path} / ${element.label || element.type}` : element.label || element.type;

    if (element.type === "Control") {
      if (!element.scope) {
        issues.push({ severity: "error", message: "Control has no scope", path: here });
      } else {
        if (form !== null) {
          const key = `${form}|${element.scope}`;
          const place = places.get(key) ?? { scope: element.scope, paths: [] };
          place.paths.push(here);
          places.set(key, place);
        }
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
      for (const child of children) visit(child, here, isModule && element.options?.variant === "search" ? here : form);
    } else if (children.length > 0) {
      issues.push({ severity: "warning", message: `${element.type} has nested elements - JSONForms does not render them`, path: here });
    }
  };

  visit(uiSchema, "", isModule ? null : "");
  if (isModule) issues.push(...moduleIssues(uiSchema, dataSchema));

  for (const { scope, paths } of places.values()) {
    if (paths.length > 1) issues.push({ severity: "warning", message: `Scope ${scope} is bound ${paths.length} times`, path: paths.join(", ") });
  }

  if (dataSchema !== undefined) {
    for (const scope of requiredScopes(dataSchema)) {
      if (!covered.has(scope) && !(isModule && isLoaded(dataSchema, scope)))
        issues.push({ severity: "warning", message: `Required property ${scope} has no control`, path: "" });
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
  /** Only server-driven modules have one. */
  formatVersion?: number;
}

/** A server-driven module the way its service publishes it. */
export interface UiModuleFile {
  formatVersion: number;
  schema: unknown;
  uischema: JsonFormsElement;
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
  if (typeof value.formatVersion === "number") bundle.formatVersion = value.formatVersion;
  if (isObject(value.messages)) {
    const messages: Messages = {};
    for (const [key, text] of Object.entries(value.messages)) if (typeof text === "string") messages[key] = text;
    if (Object.keys(messages).length > 0) bundle.messages = messages;
  }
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
  if (module) return { formatVersion: module.formatVersion, schema: dataSchema ?? {}, uischema: uiSchema, ...texts };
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
