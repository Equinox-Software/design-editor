// The entries of object expressions such as sx, style or the options of a call.

import { readStringLiteral } from "./literals.ts";
import { findOperator, matchingClose, splitTopLevel } from "./scan.ts";

interface ObjectEntries {
  /** Each key with the source of its value. */
  entries: Array<[key: string, value: string]>;
  /** What follows the closing brace. */
  rest: string;
}

/** Reads `{ a: 1, "b": x }`, with or without the outer braces; entries without a value are left out. */
function objectEntries(source: string): ObjectEntries | null {
  let text = source.trim();
  let rest = "";
  if (text.startsWith("{")) {
    const close = matchingClose(text, 0);
    if (close === -1) return null;
    rest = text.slice(close + 1).trim();
    text = text.slice(1, close);
  }
  const entries: ObjectEntries["entries"] = [];
  for (const part of splitTopLevel(text, ",")) {
    const entry = part.trim();
    const colon = findOperator(entry, [":"]);
    if (!colon) continue;
    const name = entry.slice(0, colon.index).trim();
    const key = readStringLiteral(name) ?? name;
    if (/^[A-Za-z_$][\w$-]*$/.test(key)) entries.push([key, entry.slice(colon.index + 1).trim()]);
  }
  return { entries, rest };
}

export function readObjectExpression(source: string): Record<string, string> | null {
  const object = objectEntries(source);
  return object && Object.fromEntries(object.entries);
}

const NO_TEXT = /^(-?\d+(\.\d+)?|true|false|null|undefined|\{[\s\S]*\})$/;

/** The texts in an object, a computed one as its source; null when more than the object is there. */
export function readTexts(source: string): Record<string, string> | null {
  const object = objectEntries(source);
  if (!object || object.rest !== "") return null;
  return Object.fromEntries(object.entries.flatMap(([key, value]) => (NO_TEXT.test(value) ? [] : [[key, readStringLiteral(value) ?? value]])));
}
