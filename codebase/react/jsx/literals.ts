// The texts that literals in JavaScript and JSX stand for.

import { matchingClose, skipTrivia } from "./scan.ts";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  copy: "\u00a9",
  reg: "\u00ae",
  hellip: "\u2026",
  mdash: "\u2014",
  ndash: "\u2013",
  euro: "\u20ac",
  pound: "\u00a3",
  deg: "\u00b0",
  middot: "\u00b7",
  bull: "\u2022",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  check: "\u2713",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1]?.toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? whole;
  });
}

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0", "\n": "" };

export const unescapeString = (raw: string): string =>
  raw.replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|u\{([^}]*)\}|([\s\S]))/g, (_all, byte?: string, unit?: string, point?: string, char = "") => {
    if (point !== undefined) return codePoint(point);
    const code = byte ?? unit;
    return code === undefined ? (ESCAPES[char] ?? char) : String.fromCharCode(Number.parseInt(code, 16));
  });

function codePoint(digits: string): string {
  const code = Number.parseInt(digits, 16);
  return Number.isFinite(code) ? String.fromCodePoint(code) : "";
}

export function readStringLiteral(text: string): string | null {
  if (text.length < 2) return null;
  const quote = text[0];
  if (quote !== '"' && quote !== "'") return null;
  if (text.at(-1) !== quote) return null;
  let cursor = 1;
  while (cursor < text.length - 1) {
    if (text[cursor] === "\\") cursor += 2;
    else if (text[cursor] === quote) return null;
    else cursor += 1;
  }
  return unescapeString(text.slice(1, -1));
}

function readStaticTemplate(text: string): string | null {
  if (text.length < 2 || !text.startsWith("`") || !text.endsWith("`")) return null;
  for (let cursor = 1; cursor < text.length - 1; cursor += 1) {
    if (text[cursor] === "\\") {
      cursor += 1;
      continue;
    }
    if (text[cursor] === "$" && text[cursor + 1] === "{") return null;
  }
  return unescapeString(text.slice(1, -1));
}

/** The text of a string or of a template without expressions. */
export const readText = (text: string): string | null => readStringLiteral(text) ?? readStaticTemplate(text);

export function isOnlyComments(text: string): boolean {
  const rest = text.slice(skipTrivia(text, 0)).trim();
  return rest === "" || rest === ";";
}

export function stripOuterComments(text: string): string {
  let value = text.trim();
  const start = skipTrivia(value, 0);
  value = value.slice(start);
  for (;;) {
    const trimmed = value.replace(/\s+$/, "");
    if (trimmed.endsWith("*/")) {
      const open = trimmed.lastIndexOf("/*");
      if (open !== -1) {
        value = trimmed.slice(0, open);
        continue;
      }
    }
    return trimmed;
  }
}

export function stripParens(text: string): string {
  let value = text.trim();
  for (;;) {
    const start = skipTrivia(value, 0);
    value = value.slice(start);
    if (!value.startsWith("(")) return value;
    const close = matchingClose(value, 0);
    if (close === -1) return value;
    if (value.slice(close + 1).trim() !== "") return value;
    value = value.slice(1, close).trim();
  }
}
