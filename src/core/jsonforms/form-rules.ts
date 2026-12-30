// The rules of a form: what an element looks like before anybody has filled in anything.

import { isObject, resolveScope } from "./schema.ts";
import type { JsonFormsElement } from "../design/model.ts";

/** Validates like a JSON schema validator does, for the keywords conditions are written with. */
export function accepts(schema: unknown, value: unknown): boolean {
  if (!isObject(schema)) return schema !== false;
  const all = (key: string): unknown[] => (Array.isArray(schema[key]) ? schema[key] : []);
  if ("const" in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) return false;
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) return false;
  if (schema.type !== undefined && ![schema.type].flat().some((type) => isOfType(type, value))) return false;
  if ("not" in schema && accepts(schema.not, value)) return false;
  if (all("allOf").some((part) => !accepts(part, value))) return false;
  if (all("anyOf").length > 0 && !all("anyOf").some((part) => accepts(part, value))) return false;
  if (all("oneOf").length > 0 && all("oneOf").filter((part) => accepts(part, value)).length !== 1) return false;
  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) return false;
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) return false;
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) return false;
    if (typeof schema.maximum === "number" && value > schema.maximum) return false;
  }
  if (Array.isArray(value) && typeof schema.minItems === "number" && value.length < schema.minItems) return false;
  if (isObject(value)) {
    if (all("required").some((key) => value[String(key)] === undefined)) return false;
    for (const [key, part] of Object.entries(isObject(schema.properties) ? schema.properties : {}))
      if (value[key] !== undefined && !accepts(part, value[key])) return false;
  }
  return true;
}

function isOfType(type: unknown, value: unknown): boolean {
  if (type === "null") return value === null;
  if (type === "array") return Array.isArray(value);
  if (type === "object") return isObject(value);
  if (type === "integer") return Number.isInteger(value);
  return typeof value === type;
}

/** What a new form holds: the defaults of its schema. */
function initialData(schema: unknown): unknown {
  if (!isObject(schema)) return undefined;
  if (schema.default !== undefined) return schema.default;
  if (!isObject(schema.properties)) return undefined;
  const entries = Object.entries(schema.properties).map(([key, part]) => [key, initialData(part)] as const);
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined));
}

/** How a rule leaves an element in a form nobody has filled in yet. */
export function initialState(element: JsonFormsElement, dataSchema: unknown): { isShown: boolean; isEnabled: boolean } {
  const { effect, condition } = element.rule ?? {};
  if (!condition || condition.schema === undefined) return { isShown: true, isEnabled: true };
  const scoped = condition.scope === "#" ? (dataSchema as Record<string, unknown> | undefined) : resolveScope(dataSchema, condition.scope);
  const holds = accepts(condition.schema, initialData(scoped));
  return {
    isShown: effect === "SHOW" ? holds : effect === "HIDE" ? !holds : true,
    isEnabled: effect === "ENABLE" ? holds : effect === "DISABLE" ? !holds : true,
  };
}
