// What a code field does with text: finding, checking, tidying up and the
// small edits typing needs. Pure text, no DOM.

import { parseDesign } from "../../core/format/parse.ts";
import { SLATE_PROPERTIES } from "../../core/format/words.ts";
import { STORY_WORDS } from "../../core/format/text.ts";

export interface Selection {
  start: number;
  end: number;
}

/** Replaces text[from, to) and leaves the selection at start..end. */
export interface Edit extends Selection {
  from: number;
  to: number;
  insert: string;
}

export interface Problem extends Selection {
  /** Counted from 1, as people do. */
  line: number;
  message: string;
  severity: "error" | "warning";
}

const lineStart = (text: string, at: number): number => text.lastIndexOf("\n", at - 1) + 1;
const lineEnd = (text: string, at: number): number => {
  const end = text.indexOf("\n", at);
  return end < 0 ? text.length : end;
};
const indentOf = (line: string): string => /^[ \t]*/.exec(line)![0];

// ------------------------------------------------------------ typing

const INDENT = "  ";
const PAIRS: Record<string, string> = { "{": "}", "[": "]", "(": ")", '"': '"' };
const CLOSERS = new Set(Object.values(PAIRS));

/** A new line, as far in as the text around it wants it. */
export function newLine(text: string, { start, end }: Selection): Edit {
  const indent = indentOf(text.slice(lineStart(text, start), start));
  const before = text.slice(lineStart(text, start), start).trimEnd().at(-1) ?? "";
  const isOpening = "{[(".includes(before) && before !== "";
  const inner = isOpening ? indent + INDENT : indent;
  const isBetween = isOpening && text[end] === PAIRS[before];
  const insert = `\n${inner}${isBetween ? `\n${indent}` : ""}`;
  const caret = start + 1 + inner.length;
  return { from: start, to: end, insert, start: caret, end: caret };
}

/** What typing a character does beyond inserting it; null for nothing special. */
export function typeCharacter(text: string, { start, end }: Selection, char: string): Edit | null {
  const next = text[end] ?? "";
  const before = text.slice(lineStart(text, start), start);
  if (start === end && CLOSERS.has(char) && next === char && (char !== '"' || !/\\$/.test(before)))
    return { from: start, to: start, insert: "", start: start + 1, end: start + 1 };
  if (start === end && char === "}" && before.length >= INDENT.length && before.trim() === "") {
    const caret = start - INDENT.length + 1;
    return { from: start - INDENT.length, to: end, insert: "}", start: caret, end: caret };
  }
  const close = PAIRS[char];
  if (!close) return null;
  if (start !== end) return { from: start, to: end, insert: char + text.slice(start, end) + close, start: start + 1, end: end + 1 };
  if (next !== "" && !/[\s}\]),:]/.test(next)) return null;
  if (char === '"' && (/[\w\\"]$/.test(before) || (before.match(/(?<!\\)"/g)?.length ?? 0) % 2 === 1)) return null;
  return { from: start, to: end, insert: char + close, start: start + 1, end: start + 1 };
}

/** Deletes both halves of an empty pair. */
export function deletePair(text: string, { start, end }: Selection): Edit | null {
  if (start !== end || start === 0 || PAIRS[text[start - 1]] !== text[start] || text[start] === undefined) return null;
  return { from: start - 1, to: start + 1, insert: "", start: start - 1, end: start - 1 };
}

/** Rewrites the selected lines, keeping them selected. */
function editLines(text: string, { start, end }: Selection, change: (lines: string[]) => string[]): Edit {
  const from = lineStart(text, start);
  // A selection that ends at the start of a line does not mean that line.
  const to = lineEnd(text, end > start && text[end - 1] === "\n" ? end - 1 : end);
  const lines = text.slice(from, to).split("\n");
  const changed = change(lines);
  const insert = changed.join("\n");
  if (start === end) {
    const caret = Math.max(from, start + changed[0].length - lines[0].length);
    return { from, to, insert, start: caret, end: caret };
  }
  return { from, to, insert, start: from, end: from + insert.length };
}

export function indentLines(text: string, selection: Selection, isOut: boolean): Edit {
  if (!isOut && !text.slice(selection.start, selection.end).includes("\n")) {
    const caret = selection.start + INDENT.length;
    return { from: selection.start, to: selection.end, insert: INDENT, start: caret, end: caret };
  }
  return editLines(text, selection, (lines) => lines.map((line) => (isOut ? line.replace(/^(?: {1,2}|\t)/, "") : line && INDENT + line)));
}

/** Turns the selected lines into comments, or back when all of them are. */
export function toggleComment(text: string, selection: Selection, mark: string): Edit {
  return editLines(text, selection, (lines) => {
    const filled = lines.filter((line) => line.trim() !== "");
    if (filled.length > 0 && filled.every((line) => line.trimStart().startsWith(mark)))
      return lines.map((line) => line.replace(new RegExp(`^(\\s*)${mark} ?`), "$1"));
    return lines.map((line) => (line.trim() === "" ? line : line.replace(/^(\s*)/, `$1${mark} `)));
  });
}

/** Moves the selected lines over the one above or below; null at the edge. */
export function moveLines(text: string, { start, end }: Selection, direction: -1 | 1): Edit | null {
  const from = lineStart(text, start);
  const to = lineEnd(text, end);
  const block = text.slice(from, to);
  if (direction < 0) {
    if (from === 0) return null;
    const above = lineStart(text, from - 1);
    const shift = from - above;
    return { from: above, to, insert: `${block}\n${text.slice(above, from - 1)}`, start: start - shift, end: end - shift };
  }
  if (to === text.length) return null;
  const below = lineEnd(text, to + 1);
  const shift = below - to;
  return { from, to: below, insert: `${text.slice(to + 1, below)}\n${block}`, start: start + shift, end: end + shift };
}

/** How far a search for the other bracket looks. */
const MAX_BRACKET_SEARCH = 100_000;

/** The brackets at the caret and their other halves, leaving out those in texts. */
export function matchingBrackets(text: string, caret: number): [number, number] | null {
  const at = [caret - 1, caret].find((index) => "{}[]".includes(text[index] ?? " "));
  if (at === undefined) return null;
  const isInText = (index: number): boolean => ((text.slice(lineStart(text, index), index).match(/(?<!\\)"/g) ?? []).length & 1) === 1;
  if (isInText(at)) return null;
  const isOpen = text[at] === "{" || text[at] === "[";
  const open = text[at] === "{" || text[at] === "}" ? "{" : "[";
  const close = open === "{" ? "}" : "]";
  const step = isOpen ? 1 : -1;
  for (let index = at, depth = 0; index >= 0 && index < text.length && Math.abs(index - at) < MAX_BRACKET_SEARCH; index += step) {
    if ((text[index] !== open && text[index] !== close) || isInText(index)) continue;
    depth += text[index] === open ? step : -step;
    if (depth === 0) return at < index ? [at, index] : [index, at];
  }
  return null;
}

// ------------------------------------------------------------ find

export interface FindOptions {
  isCase: boolean;
  isRegex: boolean;
}

const MAX_MATCHES = 20_000;

/** The pattern to search for; throws when it is not a valid one. */
function findPattern(query: string, { isCase, isRegex }: FindOptions): RegExp {
  return new RegExp(isRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), `gm${isCase ? "" : "i"}`);
}

export function findMatches(text: string, query: string, options: FindOptions): Selection[] {
  if (!query) return [];
  const found: Selection[] = [];
  for (const match of text.matchAll(findPattern(query, options))) {
    if (match[0] === "") continue;
    found.push({ start: match.index, end: match.index + match[0].length });
    if (found.length >= MAX_MATCHES) break;
  }
  return found;
}

/** What takes the place of a match; "$1" stands for a group only in a pattern. */
export function replacementFor(text: string, match: Selection, query: string, replacement: string, options: FindOptions): string {
  if (!options.isRegex) return replacement;
  // Run on the whole text, so that a look at what is around the match still works.
  const pattern = new RegExp(findPattern(query, options).source, `y${options.isCase ? "" : "i"}m`);
  pattern.lastIndex = match.start;
  const groups = pattern.exec(text);
  return groups
    ? replacement.replace(/\$(\d|&|\$)/g, (_, what: string) => (what === "$" ? "$" : what === "&" ? groups[0] : (groups[Number(what)] ?? "")))
    : replacement;
}

export function replaceMatches(text: string, matches: Selection[], query: string, replacement: string, options: FindOptions): string {
  const parts: string[] = [];
  let end = 0;
  for (const match of matches) {
    parts.push(text.slice(end, match.start), replacementFor(text, match, query, replacement, options));
    end = match.end;
  }
  return parts.join("") + text.slice(end);
}

// ------------------------------------------------------------ JSON

interface JsonToken extends Selection {
  kind: "text" | "number" | "word" | "sign" | "bad";
  text: string;
}

const JSON_TOKEN =
  /(?<text>"(?:[^"\\\n]|\\.)*")|(?<number>-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.]))|(?<word>[A-Za-z_$][\w$]*)|(?<sign>[{}[\],:])|(?<bad>"(?:[^"\\\n]|\\.)*|'(?:[^'\\\n]|\\.)*'?|\/\/.*|\/\*[^]*?(?:\*\/|$)|[^\s])/g;

function jsonTokens(text: string): JsonToken[] {
  return Array.from(text.matchAll(JSON_TOKEN), (match) => ({
    kind: Object.entries(match.groups!).find(([, part]) => part !== undefined)![0] as JsonToken["kind"],
    text: match[0],
    start: match.index,
    end: match.index + match[0].length,
  }));
}

type JsonValue = { text: string } | { open: "{" | "["; items: Array<{ key?: string; value: JsonValue }> };

const MAX_PROBLEMS = 50;

/** Reads JSON on past mistakes, so that all of them can be shown at once. */
function readJson(text: string): { value: JsonValue | null; problems: Problem[] } {
  const tokens = jsonTokens(text);
  const found: Array<Omit<Problem, "line">> = [];
  let at = 0;
  const report = (range: Selection, message: string, severity: Problem["severity"] = "error"): void =>
    void found.push({ start: range.start, end: Math.max(range.end, range.start + 1), message, severity });
  const last = (): Selection => {
    const { end } = tokens[at - 1] ?? { end: 0 };
    return { start: Math.max(0, end - 1), end };
  };
  const isSign = (sign: string): boolean => tokens[at]?.kind === "sign" && tokens[at].text === sign;

  const readKey = (keys: Set<string>): string => {
    const token = tokens[at];
    at += 1;
    if (token.kind !== "text") {
      report(
        token,
        token.kind === "word" || token.text.startsWith("'")
          ? `Keys need double quotes: "${token.text.replace(/^'|'$/g, "")}"`
          : `Expected a key in double quotes, not ${token.text}`,
      );
      return token.text;
    }
    if (keys.has(token.text)) report(token, `${token.text} is there twice; only the last one counts`, "warning");
    keys.add(token.text);
    return token.text;
  };

  const readContainer = (): JsonValue => {
    const opening = tokens[at];
    const open = opening.text as "{" | "[";
    const close = PAIRS[open];
    const items: Array<{ key?: string; value: JsonValue }> = [];
    const keys = new Set<string>();
    at += 1;
    while (at < tokens.length) {
      if (isSign(close)) {
        at += 1;
        return { open, items };
      }
      if (isSign(open === "{" ? "]" : "}")) {
        report(tokens[at], `Expected ${close} to close the ${open}, not ${tokens[at].text}`);
        at += 1;
        return { open, items };
      }
      if (isSign(",")) {
        report(tokens[at], "There is nothing before this comma");
        at += 1;
        continue;
      }
      let key: string | undefined;
      if (open === "{") {
        key = readKey(keys);
        if (isSign(":")) at += 1;
        else report(last(), `Missing ":" after ${key}`);
        if (at >= tokens.length || isSign(",") || isSign("}")) {
          report(last(), `Missing value of ${key}`);
          if (isSign(",")) at += 1;
          continue;
        }
      }
      items.push({ key, value: readValue() });
      if (isSign(",")) {
        at += 1;
        if (isSign(close)) report(tokens[at - 1], `Remove this comma: ${close} follows`);
      } else if (at < tokens.length && !isSign("}") && !isSign("]")) report(last(), "Missing comma after this");
    }
    report(opening, `This ${open} is never closed`);
    return { open, items };
  };

  const readValue = (): JsonValue => {
    const token = tokens[at];
    if (token.kind === "sign" && (token.text === "{" || token.text === "[")) return readContainer();
    at += 1;
    if (token.kind === "word" && !["true", "false", "null"].includes(token.text))
      report(
        token,
        /^(?:true|false|null|none|undefined)$/i.test(token.text)
          ? `Use ${/^(?:true|false)$/i.test(token.text) ? token.text.toLowerCase() : "null"} here`
          : "Texts need double quotes",
      );
    else if (token.kind === "bad") {
      report(
        token,
        token.text.startsWith("/")
          ? "JSON has no comments"
          : token.text.startsWith("'")
            ? "Texts need double quotes, not single ones"
            : token.text.startsWith('"')
              ? "This text is never closed"
              : `${token.text} does not belong here`,
      );
      // A comment stands for nothing, so the value is still to come.
      if (token.text.startsWith("/") && at < tokens.length) return readValue();
    } else if (token.kind === "sign") report(token, `Expected a value, not ${token.text}`);
    else if (token.kind === "text" && /\\(?:[^"\\/bfnrtu]|u(?![\da-fA-F]{4}))/.test(token.text)) report(token, 'Unknown escape: write a backslash as "\\\\"');
    return { text: token.text };
  };

  const value = tokens.length > 0 ? readValue() : null;
  if (at < tokens.length) report(tokens[at], "Nothing may follow the end of the JSON");
  return { value, problems: withLines(text, found) };
}

/** Adds the line numbers, in the order of the text. */
function withLines(text: string, found: Array<Omit<Problem, "line">>): Problem[] {
  let line = 1;
  let at = 0;
  return found
    .sort((a, b) => a.start - b.start)
    .slice(0, MAX_PROBLEMS)
    .map((problem) => {
      for (let next = text.indexOf("\n", at); next >= 0 && next < problem.start; next = text.indexOf("\n", at)) {
        line += 1;
        at = next + 1;
      }
      return { ...problem, line };
    });
}

export const checkJson = (text: string): Problem[] => readJson(text).problems;

const LINE_WIDTH = 80;

function writeJson(value: JsonValue, indent: string): string {
  if ("text" in value) return value.text;
  const close = PAIRS[value.open];
  if (value.items.length === 0) return value.open + close;
  if (value.open === "[" && value.items.every((item) => "text" in item.value)) {
    const line = `[${value.items.map((item) => (item.value as { text: string }).text).join(", ")}]`;
    if (indent.length + line.length <= LINE_WIDTH) return line;
  }
  const inner = indent + INDENT;
  return `${value.open}\n${value.items.map(({ key, value: item }) => `${inner}${key === undefined ? "" : `${key}: `}${writeJson(item, inner)}`).join(",\n")}\n${indent}${close}`;
}

/** Tidies up JSON without touching a single value; null while it has mistakes. */
export function formatJson(text: string): string | null {
  const { value, problems } = readJson(text);
  if (!value || problems.some((problem) => problem.severity === "error")) return null;
  return `${writeJson(value, "")}\n`;
}

// ------------------------------------------------------------ .slate

const LAYERS = ["frame", "rect", "ellipse", "text", "icon", "image"];

/** Walks the lines of a design, telling what each belongs to. */
function* slateLines(text: string): Generator<{ line: string; start: number; index: number; part: "layer" | "json" | "note" | "story"; depth: number }> {
  let start = 0;
  let depth = 0;
  let json = 0;
  let isNote = false;
  let isStory = false;
  for (const [index, line] of text.split("\n").entries()) {
    const trimmed = line.trim();
    if (isNote) {
      yield { line, start, index, part: "note", depth };
      if (line === "}") isNote = false;
    } else if (isStory) {
      yield { line, start, index, part: "story", depth };
      if (trimmed === "}") isStory = false;
    } else if (json > 0) {
      yield { line, start, index, part: "json", depth };
      json += bracesIn(line);
    } else {
      yield { line, start, index, part: "layer", depth };
      if (depth === 0 && /^jf-data\b/.test(trimmed)) json = Math.max(0, bracesIn(trimmed));
      else if (depth === 0 && /^comment\b.*\{$/.test(trimmed)) isNote = true;
      else if (depth === 0 && /^story\b.*\{$/.test(trimmed)) isStory = true;
      else if (trimmed === "}") depth = Math.max(0, depth - 1);
      else if (trimmed.endsWith("{") && !trimmed.startsWith("#")) depth += 1;
    }
    start += line.length + 1;
  }
}

const bracesIn = (line: string): number =>
  [...line.replace(/"(?:[^"\\]|\\.)*"/g, "").matchAll(/[{}]/g)].reduce((sum, [brace]) => sum + (brace === "{" ? 1 : -1), 0);

/** The known word closest to a misspelled one. */
function closest(word: string, known: Iterable<string>): string | null {
  let best: string | null = null;
  let least = Math.max(1, Math.floor(word.length / 3)) + 1;
  for (const other of known) {
    const distance = editDistance(word, other);
    if (distance < least) [best, least] = [other, distance];
  }
  return best;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1)
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}

const didYouMean = (word: string, known: Iterable<string>): string => {
  const guess = closest(word, known);
  return guess ? ` - did you mean "${guess}"?` : "";
};

/** How long looking for further mistakes may take. */
const CHECK_TIME = 250;

/** Everything that keeps a design from being read, and what it would silently ignore. */
export function checkSlate(text: string): Problem[] {
  const found: Array<Omit<Problem, "line">> = [];
  const lines = text.split("\n");
  const starts = [0];
  for (const line of lines) starts.push(starts.at(-1)! + line.length + 1);
  const placeOf = (index: number, message: string): Selection => {
    const line = lines[index];
    const word = /"([^"\s]+)"/.exec(message)?.[1];
    const at = word ? line.indexOf(word) : -1;
    if (word && at >= 0) return { start: starts[index] + at, end: starts[index] + at + word.length };
    return { start: starts[index] + indentOf(line).length, end: starts[index] + Math.max(line.trimEnd().length, indentOf(line).length + 1) };
  };

  // The parser stops at the first mistake, so each one is taken out to get to the next.
  const rest = [...lines];
  const seen = new Set<number>();
  const start = performance.now();
  while (found.length < MAX_PROBLEMS && performance.now() - start < CHECK_TIME) {
    try {
      parseDesign(rest.join("\n"));
      break;
    } catch (error) {
      const [, number, message] = /^line (\d+): ([^]*)$/.exec(error instanceof Error ? error.message : "") ?? [];
      const index = Number(number) - 1;
      if (!message || seen.has(index)) break;
      seen.add(index);
      const type = /^unknown node type "(.*)"$/.exec(message)?.[1];
      found.push({
        ...placeOf(index, message),
        message: message[0].toUpperCase() + message.slice(1) + (type ? didYouMean(type, LAYERS) : ""),
        severity: "error",
      });
      if (message.startsWith("unclosed")) break;
      const bare = lines[index].trim();
      rest[index] = bare.endsWith("{") && !bare.startsWith("jf-data") ? 'frame "" {' : "";
    }
  }

  const tokens = new Set(Array.from(text.matchAll(/^token[ \t]+(\S+)/gm), ([, name]) => name));
  const properties = Object.keys(SLATE_PROPERTIES);
  /** Libraries bring tokens of their own, which this text does not show. */
  const usesLibraries = /^use\s/m.test(text);
  for (const { line, start: from, part, depth } of slateLines(text)) {
    if (part !== "layer") continue;
    const bare = line.trim();
    if (bare === "" || bare === "}" || bare.startsWith("#")) continue;
    const own = /^set\s+"(?:[^"\\]|\\.)*"\s+(.*)$/.exec(bare)?.[1] ?? bare;
    const word = own.split(/\s/, 1)[0];
    if (depth > 0 && !own.endsWith("{") && !LAYERS.includes(word) && !Object.hasOwn(SLATE_PROPERTIES, word)) {
      const at = from + line.lastIndexOf(own);
      found.push({ start: at, end: at + word.length, message: `"${word}" is unknown and has no effect${didYouMean(word, properties)}`, severity: "warning" });
    }
    for (const { index, 0: use, 1: name } of line.replace(/"(?:[^"\\]|\\.)*"/g, (quoted) => " ".repeat(quoted.length)).matchAll(/@([\w./-]+)/g)) {
      if (!usesLibraries && !tokens.has(name))
        found.push({
          start: from + index,
          end: from + index + use.length,
          message: `There is no token ${use}${didYouMean(name, tokens)}`,
          severity: "warning",
        });
    }
  }
  return withLines(text, found);
}

/** Tidies up indentation, spaces and empty lines; comments and values stay as they are. */
export function formatSlate(text: string): string {
  const out: string[] = [];
  let depth = 0;
  let json: string[] | null = null;
  const push = (line: string): void => {
    if (line !== "" || (out.length > 0 && out.at(-1) !== "")) out.push(line);
  };
  const flushJson = (): void => {
    if (!json) return;
    const [head, ...body] = json;
    const tail = body.pop() ?? "";
    const tidy = formatJson(body.join("\n"));
    push(head);
    out.push(
      ...(tidy === null
        ? body
        : tidy
            .trimEnd()
            .split("\n")
            .map((line) => INDENT + line)),
      tail.trim(),
    );
    json = null;
  };
  for (const { line, part } of slateLines(text)) {
    if (part !== "json") flushJson();
    if (part === "note") {
      out.push(line);
      continue;
    }
    if (part === "json") {
      json?.push(line);
      continue;
    }
    const bare = line.trim();
    if (/^jf-data\s*\{$/.test(bare)) {
      json = ["jf-data {"];
      continue;
    }
    if (bare === "}") {
      depth = Math.max(0, depth - 1);
      if (out.at(-1) === "") out.pop();
    }
    if (bare === "" && out.at(-1)?.endsWith("{")) continue;
    const tidy =
      bare.startsWith("#") || /^(?:jf-|image-data )/.test(bare)
        ? bare
        : bare.replace(/("(?:[^"\\]|\\.)*")|\s+/g, (_, quoted: string | undefined) => quoted ?? " ").replace(/\s*\{$/, " {");
    // Screens stand apart from each other.
    if (depth === 0 && tidy.endsWith("{") && out.at(-1) === "}") out.push("");
    push(tidy && INDENT.repeat(depth) + tidy);
    if (bare !== "}" && tidy.endsWith("{") && !tidy.startsWith("#")) depth += /^comment\b/.test(tidy) && depth === 0 ? 0 : 1;
  }
  flushJson();
  while (out.at(-1) === "") out.pop();
  return `${out.join("\n")}\n`;
}

// ------------------------------------------------------------ suggestions

export interface Suggestion {
  label: string;
  /** What is typed for it, when that is more than the label. */
  insert?: string;
  hint?: string;
}

export interface Suggestions {
  /** Where the word starts that a suggestion replaces. */
  from: number;
  items: Suggestion[];
}

const MAX_SUGGESTIONS = 40;

function matching(items: Suggestion[], typed: string): Suggestion[] {
  const wanted = typed.toLowerCase();
  const fits = items.filter(({ label }) => label.toLowerCase().includes(wanted) && label !== typed);
  return fits.sort((a, b) => Number(b.label.toLowerCase().startsWith(wanted)) - Number(a.label.toLowerCase().startsWith(wanted))).slice(0, MAX_SUGGESTIONS);
}

const unique = (values: Iterable<string>): Suggestion[] => [...new Set(values)].map((label) => ({ label }));

export function suggestSlate(text: string, caret: number): Suggestions | null {
  const line = text.slice(lineStart(text, caret), caret);
  if (line.trimStart().startsWith("#")) return null;
  const token = /@([\w./-]*)$/.exec(line);
  if (token) {
    const items = Array.from(text.matchAll(/^token[ \t]+(\S+)[ \t]+(\S+)/gm), ([, name, value]) => ({ label: `@${name}`, hint: value }));
    return { from: caret - token[0].length, items: matching(items, token[0]) };
  }
  const quoted = /^\s*(?:set\s+"(?:[^"\\]|\\.)*"\s+)?(link|or|step|instance|state|screen)\s+(?:.*\s)?"([^"]*)$/.exec(line);
  // What people do and expect is their own text, not a name to pick.
  if (quoted && / (?:when|do|expect) "[^"]*$/.test(line)) return null;
  if (quoted) {
    const word = / state "[^"]*$/.test(line) ? "state" : quoted[1] === "instance" ? "master" : quoted[1] === "state" ? "state" : "screen";
    const items = unique(Array.from(text.matchAll(new RegExp(`^\\s*${word}\\s+"((?:[^"\\\\]|\\\\.)*)"`, "gm")), ([, name]) => name));
    return { from: caret - quoted[2].length, items: matching(items, quoted[2]) };
  }
  const first = /^(\s*)([a-z-]*)$/.exec(line);
  if (first) {
    const isInside = first[1] !== "";
    if (isInside && [...slateLines(text.slice(0, caret))].at(-1)?.part === "story")
      return {
        from: caret - first[2].length,
        items: matching(
          Object.entries(STORY_WORDS).map(([label, { hint }]) => ({ label, hint })),
          first[2],
        ),
      };
    const layers = LAYERS.map((label) => ({ label, insert: `${label} "`, hint: "layer" }));
    const words = isInside
      ? [
          ...Object.entries(SLATE_PROPERTIES).map(([label, { hint }]) => ({ label, hint })),
          ...layers.filter(({ label }) => !Object.hasOwn(SLATE_PROPERTIES, label)),
        ]
      : [
          ...layers,
          { label: "story", insert: 'story "', hint: "what somebody wants to get done" },
          { label: "requirement", insert: 'requirement "R-', hint: "what the design has to do" },
          { label: "token", hint: "a color with a name" },
          { label: "name", hint: "of the design" },
          { label: "use", hint: '"file" to share tokens and components from' },
          { label: "guide", hint: "x or y and a position" },
        ];
    return { from: caret - first[2].length, items: matching(words, first[2]) };
  }
  const value = /^\s*(?:set\s+"(?:[^"\\]|\\.)*"\s+)?([a-z-]+)\s+(?:.*\s)?([\w-]*)$/.exec(line);
  const values = value && Object.hasOwn(SLATE_PROPERTIES, value[1]) ? SLATE_PROPERTIES[value[1]].values : undefined;
  return value && values ? { from: caret - value[2].length, items: matching(unique(values), value[2]) } : null;
}

/** Suggests values by the key they belong to. */
export function suggestJson(text: string, caret: number, values: Record<string, Suggestion[]>): Suggestions | null {
  const value = /"((?:[^"\\]|\\.)*)"\s*:\s*"([^"]*)$/.exec(text.slice(lineStart(text, caret), caret));
  if (!value || !Object.hasOwn(values, value[1])) return null;
  return { from: caret - value[2].length, items: matching(values[value[1]], value[2]) };
}
