// Reads and writes single values of a .slate line.

import type { NodeLink, Requirement, Story } from "../design/model.ts";
import { withUnknown } from "./unknown-lines.ts";
import { fail, NUMERIC } from "./words.ts";

/**
 * Reads a quoted string starting at `start` (which must be a `"`).
 * Supports the escapes `\"` and `\\`; any other backslash is kept verbatim.
 */
export function readQuoted(source: string, start: number, lineNo: number): { value: string; end: number } {
  if (source[start] !== '"') fail(lineNo, "expected a quoted string");
  let value = "";
  let index = start + 1;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\") {
      const next = source[index + 1];
      if (next === '"' || next === "\\") {
        value += next;
        index += 2;
        continue;
      }
      if (next === "n") {
        value += "\n";
        index += 2;
        continue;
      }
      value += char;
      index += 1;
      continue;
    }
    if (char === '"') return { value, end: index + 1 };
    value += char;
    index += 1;
  }
  return fail(lineNo, "unterminated quoted string");
}

/** Reads the text of a layer. A text layer without its block would otherwise pass for one. */
export function readWholeQuoted(source: string, lineNo: number): string {
  const { value, end } = readQuoted(source, 0, lineNo);
  const rest = source.slice(end).trim();
  if (rest) fail(lineNo, `unexpected "${rest}" after the text; a text layer is written as text "${value}" x y width height { }`);
  return value;
}

/** Reads `"Main" key "value" key "value"`; null when something else is in there. */
function readFields<K extends string>(source: string, keys: readonly K[], lineNo: number): { main: string; fields: Partial<Record<K, string>> } | null {
  const main = readQuoted(source, 0, lineNo);
  const fields: Partial<Record<K, string>> = {};
  let rest = source.slice(main.end).trim();
  while (rest !== "") {
    const key = keys.find((word) => rest.startsWith(`${word} `));
    if (!key || key in fields) return null;
    rest = rest.slice(key.length).trim();
    const value = readQuoted(rest, 0, lineNo);
    fields[key] = value.value;
    rest = rest.slice(value.end).trim();
  }
  return { main: main.value, fields };
}

export function readTarget(source: string, lineNo: number, word: "link" | "or"): Omit<NodeLink, "or"> {
  const read = readFields(source, ["state", "when"], lineNo);
  if (!read) fail(lineNo, `${word} expects ${word} "Screen" or ${word} "Screen" state "loading" when "the network is slow"`);
  return { screen: read.main, ...read.fields };
}

/** What a line of a story can start with. */
export const STORY_WORDS: Record<string, { hint: string }> = {
  tracks: { hint: '"SHOP-12", what it stands for' },
  as: { hint: '"returning customer"' },
  want: { hint: '"to pay with a saved card"' },
  so: { hint: '"checkout takes seconds"' },
  step: { hint: '"Cart" state "empty" do "…" expect "…"' },
};

/** Reads one line inside of a `story` block; false when it is none a story knows. */
export function readStoryLine(story: Story, line: string, lineNo: number): boolean {
  const word = line.split(/\s+/, 1)[0];
  const rest = line.slice(word.length).trim();
  if (word === "as" || word === "want" || word === "so") story[word] = readQuoted(rest, 0, lineNo).value;
  else if (word === "tracks") story.tracks = [...(story.tracks ?? []), readQuoted(rest, 0, lineNo).value];
  else if (word === "step") {
    const read = readFields(rest, ["state", "do", "expect"], lineNo);
    if (!read) fail(lineNo, 'step expects step "Screen" state "error" do "Press Retry" expect "a message says why"');
    const { state, do: action, expect } = read.fields;
    story.steps.push({
      screen: read.main,
      ...(state === undefined ? {} : { state }),
      ...(action === undefined ? {} : { action }),
      ...(expect === undefined ? {} : { expect }),
    });
  } else return false;
  return true;
}

export const storyLines = (story: Story): string[] => {
  const line = (word: string, value: string | undefined): string[] => (value === undefined ? [] : [`${word} "${escapeQuoted(value)}"`]);
  const known = [
    ...(story.tracks ?? []).flatMap((ref) => line("tracks", ref)),
    ...line("as", story.as),
    ...line("want", story.want),
    ...line("so", story.so),
    ...story.steps.map((step) =>
      [...line("step", step.screen), ...line("state", step.state), ...line("do", step.action), ...line("expect", step.expect)].join(" "),
    ),
  ];
  return withUnknown(known, story.unknown);
};

/** Reads what follows the word `requirement`. */
export function readRequirement(source: string, lineNo: number): Requirement {
  const read = readFields(source, ["title", "under", "details"], lineNo);
  if (!read?.fields.title) fail(lineNo, 'requirement expects requirement "R-1" title "Pay with a saved card" under "Checkout" details "…"');
  const { title, under, details } = read.fields;
  return { id: read.main, title, ...(under ? { group: under } : {}), ...(details ? { details } : {}) };
}

export const requirementLine = ({ id, title, group, details }: Requirement): string =>
  [
    ["requirement", id],
    ["title", title],
    ["under", group],
    ["details", details],
  ]
    .flatMap(([word, value]) => (value ? [`${word} "${escapeQuoted(value)}"`] : []))
    .join(" ");

/** Inverse of `readQuoted` for serialization. */
export function escapeQuoted(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n");
}

export function parseNumber(token: string, lineNo: number): number {
  if (!NUMERIC.test(token)) fail(lineNo, `invalid number "${token}"`);
  return Number(token);
}

/** Deterministic number output: no trailing zeros, no negative zero. */
export function formatNumber(value: number): string {
  return Object.is(value, -0) ? "0" : String(value);
}

/** Copies JSON with object keys sorted, so metadata serializes deterministically. */
function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) sorted[key] = sortJson((value as Record<string, unknown>)[key]);
    return sorted;
  }
  return value;
}

export function stableJson(value: unknown): string {
  return JSON.stringify(sortJson(value));
}

/**
 * Tracks brace depth across one line of JSON, ignoring braces inside strings.
 * Used to find where a `jf-data { ... }` block ends.
 */
export function braceDepth(line: string, depth: number): number {
  let inString = false;
  let escaped = false;
  for (const char of line) {
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") depth -= 1;
  }
  return depth;
}
