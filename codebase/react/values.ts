// Values that component parameters and constants have while a screen is drawn.

import { classifyValue, type JsxValue } from "./jsx-tree.ts";

function defaultValue(entry: string): JsxValue | undefined {
  const equals = findTopLevel(entry, "=");
  if (equals === -1) return undefined;
  const right = entry.slice(equals + 1).trim();
  if (!right) return undefined;
  const value = classifyValue(right);
  return value.kind === "raw" ? undefined : value;
}

function findTopLevel(text: string, needle: string): number {
  let depth = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"' || char === "'" || char === "`") {
      const quote = char;
      cursor += 1;
      while (cursor < text.length) {
        if (text[cursor] === "\\") cursor += 2;
        else if (text[cursor] === quote) {
          cursor += 1;
          break;
        } else cursor += 1;
      }
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1);
    if (depth === 0 && text.startsWith(needle, cursor)) return cursor;
    cursor += 1;
  }
  return -1;
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start <= text.length) {
    const index = findTopLevel(text.slice(start), separator);
    if (index === -1) {
      parts.push(text.slice(start));
      break;
    }
    parts.push(text.slice(start, start + index));
    start += index + separator.length;
  }
  return parts;
}

export function paramValues(params: string): Record<string, JsxValue> {
  const values: Record<string, JsxValue> = {};
  const brace = params.indexOf("{");
  if (brace === -1) return values;
  let depth = 0;
  let end = -1;
  for (let index = brace; index < params.length; index += 1) {
    const char = params[index];
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  if (end === -1) return values;
  for (const rawEntry of splitTopLevel(params.slice(brace + 1, end), ",")) {
    const entry = rawEntry.trim().replace(/^\.\.\./, "");
    if (!entry) continue;
    const equals = findTopLevel(entry, "=");
    const binding = (equals === -1 ? entry : entry.slice(0, equals)).trim();
    let local = binding;
    const colon = findTopLevel(binding, ":");
    if (colon !== -1) {
      const after = binding.slice(colon + 1).trim();
      if (/^[A-Za-z_$][\w$]*$/.test(after)) local = after;
      else if (/^[A-Za-z_$][\w$]*\s*\??$/.test(binding.slice(0, colon).trim())) local = binding.slice(0, colon).replace(/\?/g, "").trim();
    }
    if (!/^[A-Za-z_$][\w$]*$/.test(local)) continue;
    if (equals === -1) continue;
    const value = defaultValue(entry);
    if (value) values[local] = value;
  }
  return values;
}
