// Reads the attributes of an element.

import { readText } from "./jsx/literals.ts";
import type { JsxElement, JsxValue } from "./jsx/tree.ts";

export type Primitive = string | number | boolean;

/** The first of some attributes that is a plain text or number. */
export function stringAttr(element: JsxElement, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = element.attrs[name];
    if (!value || value.kind === "boolean" || value.kind === "jsx") continue;
    return value.kind === "string" || value.kind === "number" ? String(value.value) : undefined;
  }
  return undefined;
}

export function boolAttr(element: JsxElement, name: string): boolean {
  const value = element.attrs[name];
  if (!value) return false;
  if (value.kind === "boolean") return value.value;
  if (value.kind === "string") return value.value !== "false" && value.value !== "";
  if (value.kind === "number") return value.value !== 0;
  if (value.kind === "raw") return value.text.trim() !== "false" && value.text.trim() !== "0";
  return false;
}

export function primitiveRaw(raw: string): Primitive | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  const literal = readText(text);
  if (literal !== null) return literal;
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return Number(text);
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^[A-Za-z_$][\w$]*$/.test(text)) return text;
  return undefined;
}

export function attrPrimitive(value: JsxValue | undefined): Primitive | undefined {
  if (!value) return undefined;
  if (value.kind === "string" || value.kind === "number" || value.kind === "boolean") return value.value;
  if (value.kind === "raw") return primitiveRaw(value.text);
  return undefined;
}
