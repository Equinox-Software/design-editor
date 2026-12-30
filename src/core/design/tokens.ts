// Color tokens: what a design can refer to, and the color a reference stands for.

import type { DesignDoc } from "./model.ts";

/** All tokens a document can reference: library tokens with local ones on top. */
export function allTokens(doc: DesignDoc): Record<string, string> {
  if (!doc.library || Object.keys(doc.library.tokens).length === 0) return doc.tokens;
  return { ...doc.library.tokens, ...doc.tokens };
}

/** Resolves "@token" chains against the document and library tokens; other values pass through. */
export function resolveColor(doc: DesignDoc, value: string): string {
  if (!value.startsWith("@")) return value;
  const local = doc.tokens;
  const shared = doc.library?.tokens;
  const token = (name: string): string | undefined => {
    const own = local[name];
    return own !== undefined ? own : shared?.[name];
  };
  const name = value.slice(1);
  const first = token(name);
  if (first === undefined) return "#FF00AA"; // missing token - obviously wrong magenta
  if (!first.startsWith("@")) return first;
  const seen = new Set<string>([name]);
  let current = first;
  while (current.startsWith("@")) {
    const nextName = current.slice(1);
    if (seen.has(nextName)) return "#FF00AA"; // a cycle - obviously wrong magenta
    seen.add(nextName);
    const next = token(nextName);
    if (next === undefined) return "#FF00AA"; // missing token - obviously wrong magenta
    current = next;
  }
  return current;
}
