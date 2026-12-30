// The texts that values and elements show.

import { humanize } from "../../src/core/jsonforms/schema.ts";
import { stringAttr } from "./attributes.ts";
import type { TextContext } from "./context.ts";
import { iconNameFor } from "./icon-names.ts";
import type { JsxChild, JsxElement, JsxValue } from "./jsx/tree.ts";

const RESERVED_TEXT = new Set([
  "children",
  "props",
  "state",
  "rest",
  "items",
  "data",
  "index",
  "key",
  "id",
  "ref",
  "event",
  "e",
  "loading",
  "error",
  "isLoading",
  "isOpen",
  "open",
  "closed",
  "disabled",
  "hidden",
  "visible",
  "value",
  "onClick",
  "onChange",
  "className",
  "style",
]);

export function valueToString(value: JsxValue | undefined, ctx: TextContext, fallbackIdent = true): string | undefined {
  if (!value) return undefined;
  switch (value.kind) {
    case "string":
      return value.value;
    case "number":
      return String(value.value);
    case "boolean":
      return value.value ? "true" : undefined;
    case "message":
      return messageText(value.key, value.defaultMessage, ctx);
    case "ident": {
      const resolved = ctx.values[value.name];
      if (resolved) {
        const text = valueToString(resolved, ctx, fallbackIdent);
        if (text !== undefined) return text;
      }
      if (!fallbackIdent || RESERVED_TEXT.has(value.name)) return undefined;
      return humanize(value.name);
    }
    case "jsx":
      return elementText(value.node, ctx);
    case "raw":
      return undefined;
  }
}

export function stringAttrText(element: JsxElement, ctx: TextContext, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = element.attrs[name];
    if (!value) continue;
    const text = valueToString(value, ctx, false);
    if (text !== undefined) return text;
  }
  return undefined;
}

function messageText(key: string, fallback: string | undefined, ctx: TextContext): string {
  if (ctx.messages[key] !== undefined) return ctx.messages[key];
  if (fallback !== undefined) return fallback;
  const tail = key.split(/[./:]/).pop() ?? key;
  return humanize(tail);
}

const BR = "\u0001";

export function normalizeText(raw: string): string {
  const chunks = raw.split(BR).map((chunk) => chunk.replace(/\s+/g, " ").trim());
  return chunks.filter(Boolean).join("\n");
}

export function cleanInline(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function textParts(children: JsxChild[], ctx: TextContext): string {
  let out = "";
  for (const child of children) {
    if (child.kind === "text") out += child.value;
    else if (child.kind === "expr") {
      if (child.value.kind === "jsx") out += textParts(child.value.node.children, ctx);
      else {
        const text = valueToString(child.value, ctx, true);
        if (text !== undefined) out += text;
      }
    } else if (child.tag === "br") out += BR;
    else if (child.tag === "FormattedMessage") out += formattedMessageText(child, ctx);
    else if (iconNameFor(child)) continue;
    else out += textParts(child.children, ctx);
  }
  return out;
}

function formattedMessageText(element: JsxElement, ctx: TextContext): string {
  const id = stringAttr(element, "id");
  const fallback = stringAttr(element, "defaultMessage");
  if (id) return messageText(id, fallback, ctx);
  if (fallback) return fallback;
  return normalizeText(textParts(element.children, ctx));
}

export function elementText(element: JsxElement, ctx: TextContext): string {
  if (element.tag === "FormattedMessage") return formattedMessageText(element, ctx);
  if (element.tag === "br") return "\n";
  if (iconNameFor(element)) return "";
  return normalizeText(textParts(element.children, ctx));
}
