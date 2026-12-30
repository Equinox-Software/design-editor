// Finds what keeps a form from working.

import { resolveRef, isObject, resolveScope } from "./schema.ts";
import type { JsonFormsElement } from "../design/model.ts";
import type { JsonFormsIssue } from "./form-issue.ts";
import { isUiModule } from "./ui-module.ts";
import { readElements, isLayoutElement } from "./controls.ts";
import { moduleIssues } from "./module-checks.ts";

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

/** An element with the names of those it is in, and the form it is entered in. */
interface Placed {
  element: JsonFormsElement;
  path: string;
  /** Null where values are only shown. */
  form: string | null;
}

/** The fields of a module are entered in its searches, everywhere else it may show them repeatedly. */
function* placedElements(element: JsonFormsElement, around: string, form: string | null, isModule: boolean): Generator<Placed> {
  const name = element.label || element.type;
  const path = around ? `${around} / ${name}` : name;
  yield { element, path, form };
  if (!isLayoutElement(element)) return;
  const inner = isModule && element.options?.variant === "search" ? path : form;
  for (const child of readElements(element)) yield* placedElements(child, path, inner, isModule);
}

function controlIssues({ element, path }: Placed, dataSchema: unknown): JsonFormsIssue[] {
  if (element.type !== "Control") return [];
  if (!element.scope) return [{ severity: "error", message: "Control has no scope", path }];
  if (dataSchema === undefined || resolveScope(dataSchema, element.scope)) return [];
  return [{ severity: "error", message: `Scope ${element.scope} does not exist in the data schema`, path }];
}

function ruleIssues({ element, path }: Placed, dataSchema: unknown): JsonFormsIssue[] {
  if (!element.rule) return [];
  const scope = element.rule.condition?.scope;
  if (!scope) return [{ severity: "warning", message: "Rule has no condition scope", path }];
  if (dataSchema === undefined || resolveScope(dataSchema, scope)) return [];
  return [{ severity: "warning", message: `Rule condition ${scope} does not exist in the data schema`, path }];
}

function layoutIssues({ element, path }: Placed): JsonFormsIssue[] {
  const { type } = element;
  const children = readElements(element);
  const warn = (message: string): JsonFormsIssue => ({ severity: "warning", message, path });
  if (!isLayoutElement(element)) return children.length > 0 ? [warn(`${type} has nested elements - JSONForms does not render them`)] : [];
  const strangers = type === "Categorization" ? children.filter((child) => child.type !== "Category") : [];
  return [
    ...(children.length === 0 ? [warn(`${type} has no elements`)] : []),
    ...((type === "Group" || type === "Category") && !element.label ? [warn(`${type} has no label`)] : []),
    ...strangers.map((child): JsonFormsIssue => ({ severity: "error", message: `Categorization children must be Category, found ${child.type}`, path })),
  ];
}

/** Fields that can be entered more than once within a form. */
function repeatedScopes(placed: Placed[]): JsonFormsIssue[] {
  const controls = placed.filter(({ element, form }) => element.type === "Control" && element.scope && form !== null);
  return [...Map.groupBy(controls, ({ element, form }) => `${form}|${element.scope}`).values()]
    .filter((same) => same.length > 1)
    .map((same) => ({
      severity: "warning",
      message: `Scope ${same[0].element.scope} is bound ${same.length} times`,
      path: same.map(({ path }) => path).join(", "),
    }));
}

function missingControls(placed: Placed[], dataSchema: unknown, isModule: boolean): JsonFormsIssue[] {
  if (dataSchema === undefined) return [];
  const covered = new Set(placed.filter(({ element }) => element.type === "Control").map(({ element }) => element.scope));
  return requiredScopes(dataSchema)
    .filter((scope) => !covered.has(scope) && !(isModule && isLoaded(dataSchema, scope)))
    .map((scope) => ({ severity: "warning", message: `Required property ${scope} has no control`, path: "" }));
}

/**
 * Checks a ui schema (and, when given, the data schema): unresolvable scopes,
 * duplicate controls, required properties nobody renders, empty layouts,
 * bad Categorization children and unlabelled groups.
 */
export function jsonformsIssues(uiSchema: JsonFormsElement | null, dataSchema?: unknown): JsonFormsIssue[] {
  if (!uiSchema) return [{ severity: "error", message: "Nothing is bound to JSONForms yet - bind a layer or import a ui schema.", path: "" }];
  const isModule = isUiModule(uiSchema);
  const placed = [...placedElements(uiSchema, "", isModule ? null : "", isModule)];
  return [
    ...placed.flatMap((place) => [...controlIssues(place, dataSchema), ...ruleIssues(place, dataSchema), ...layoutIssues(place)]),
    ...(isModule ? moduleIssues(uiSchema, dataSchema) : []),
    ...repeatedScopes(placed),
    ...missingControls(placed, dataSchema, isModule),
  ];
}
