// Splits code into colored pieces, one line at a time, so an editor only has
// to look at the lines on screen. Pure text, no DOM.

import { escapeHtml } from "../../shared/text.ts";

export type Language = "slate" | "json" | "rust" | "script" | "shell" | "diff";
export type TokenKind = "" | "key" | "keyword" | "string" | "number" | "color" | "name" | "comment" | "added" | "removed";
export type Token = [text: string, kind: TokenKind];

/** What a line leaves open for the next one: the text that closes it, or how deep JSON is nested. */
export type LineState = string | number;

export const START: LineState = "";

/** Lines this long are data, such as a picture; they stay plain. */
const MAX_COLORED_LINE = 5000;

const JSON_PARTS =
  /(?<key>"(?:[^"\\]|\\.)*"(?=\s*:))|(?<string>"(?:[^"\\]|\\.)*"?)|(?<number>-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(?<keyword>\b(?:true|false|null)\b)/g;
const SLATE_PARTS =
  /(?<key>"(?:[^"\\]|\\.)*"(?=\s*:))|(?<string>"(?:[^"\\]|\\.)*"?)|(?<color>#[0-9a-fA-F]{3,8}\b|@[\w./-]+)|(?<number>(?<![\w-])-?\d+(?:\.\d+)?\b)|(?<name>[A-Za-z][\w:-]*)/g;
const SHELL_PARTS = /(?<comment>(?<=^|\s)#.*)|(?<string>"(?:[^"\\]|\\.)*"?|'[^']*'?)|(?<name>\$\{?\w+\}?)|(?<key>(?<=\s)--?[A-Za-z][\w-]*)/g;

const RUST_WORDS =
  "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while";
const SCRIPT_WORDS =
  "as async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof interface let new null of return static super switch this throw true try type typeof undefined var void while yield";

const codeParts = (words: string, strings: string): RegExp =>
  new RegExp(
    `(?<comment>//.*|/\\*.*?(?:\\*/|$))|(?<string>${strings})|(?<keyword>\\b(?:${words.replaceAll(" ", "|")})\\b)|(?<number>\\b(?:0x[\\da-fA-F_]+|\\d[\\d_]*(?:\\.\\d+)?)(?:[iuf]\\d+)?\\b)|(?<name>\\b(?:[A-Z]\\w*|\\w+(?=!\\s*[(\\[{])))`,
    "g",
  );
const RUST_PARTS = codeParts(RUST_WORDS, `"(?:[^"\\\\]|\\\\.)*(?:"|$)|'(?:[^'\\\\]|\\\\.)'`);
const SCRIPT_PARTS = codeParts(SCRIPT_WORDS, "\"(?:[^\"\\\\]|\\\\.)*\"?|'(?:[^'\\\\]|\\\\.)*'?|`(?:[^`\\\\]|\\\\.)*(?:`|$)");

/** Inside the text of a comment, which ends with a brace at the start of a line. */
const COMMENT_BODY = "comment";
const SLATE_WORDS = new Set(["comment", "name", "token", "story", "requirement", "use", "guide", "frame", "rect", "ellipse", "text", "icon", "image"]);

function split(line: string, parts: RegExp): Token[] {
  const tokens: Token[] = [];
  let end = 0;
  for (const match of line.matchAll(parts)) {
    if (match.index > end) tokens.push([line.slice(end, match.index), ""]);
    const kind = Object.entries(match.groups!).find(([, text]) => text !== undefined)![0] as TokenKind;
    tokens.push([match[0], kind]);
    end = match.index + match[0].length;
  }
  if (end < line.length) tokens.push([line.slice(end), ""]);
  return tokens;
}

function jsonDepth(line: string, depth: number): number {
  for (const [bracket] of line.replace(/"(?:[^"\\]|\\.)*"/g, "").matchAll(/[{}]/g)) depth += bracket === "{" ? 1 : -1;
  return Math.max(0, depth);
}

function slateLine(line: string, state: LineState): [Token[], LineState] {
  if (typeof state === "number") return [split(line, JSON_PARTS), jsonDepth(line, state) || START];
  if (state === COMMENT_BODY && line !== "}") return [[[line, "string"]], state];
  const [, indent, word, rest] = /^(\s*)([^\s{}]*)(.*)$/s.exec(line)!;
  if (word.startsWith("#")) return [[[line, "comment"]], START];
  const head: Token[] = [
    [indent, ""],
    [word, SLATE_WORDS.has(word) ? "keyword" : "key"],
  ];
  if (word === "jf-data") return [[...head, ...split(rest, JSON_PARTS)], jsonDepth(rest, 0) || START];
  return [[...head, ...split(rest, SLATE_PARTS)], word === "comment" && indent === "" && rest.trimEnd().endsWith("{") ? COMMENT_BODY : START];
}

/** The delimiter a line of code ends inside of. */
function openAfter(tokens: Token[]): LineState {
  const [text, kind] = tokens.at(-1) ?? ["", ""];
  if (kind === "comment" && text.startsWith("/*") && !(text.length > 3 && text.endsWith("*/"))) return "*/";
  if (kind !== "string" || !/^["`]/.test(text)) return START;
  const isClosed = text.length > 1 && text.endsWith(text[0]) && !/(?:^|[^\\])(?:\\\\)*\\$/.test(text.slice(0, -1));
  return isClosed ? START : text[0];
}

function codeLine(line: string, state: LineState, language: "rust" | "script"): [Token[], LineState] {
  const before: Token[] = [];
  let rest = line;
  if (state) {
    const close = state === "*/" ? /^.*?\*\// : state === "`" ? /^(?:[^`\\]|\\.)*`/ : /^(?:[^"\\]|\\.)*"/;
    const kind = state === "*/" ? "comment" : "string";
    const inside = close.exec(line)?.[0];
    if (inside === undefined) return [[[line, kind]], state];
    before.push([inside, kind]);
    rest = line.slice(inside.length);
  }
  const tokens = split(rest, language === "rust" ? RUST_PARTS : SCRIPT_PARTS);
  const open = openAfter(tokens);
  return [[...before, ...tokens], language === "script" && open === '"' ? START : open];
}

/** Colors one line, given what the line before it left open. */
export function tokenizeLine(language: Language, line: string, state: LineState = START): { tokens: Token[]; state: LineState } {
  if (line.length > MAX_COLORED_LINE) return { tokens: [[line, ""]], state };
  let tokens: Token[];
  if (language === "slate") [tokens, state] = slateLine(line, state);
  else if (language === "json") tokens = split(line, JSON_PARTS);
  else if (language === "shell") tokens = split(line, SHELL_PARTS);
  else if (language === "diff")
    tokens = [[line, /^(?:\+\+\+|---|@@|diff |index )/.test(line) ? "comment" : line.startsWith("+") ? "added" : line.startsWith("-") ? "removed" : ""]];
  else [tokens, state] = codeLine(line, state, language);
  return { tokens: tokens.filter(([text]) => text !== ""), state };
}

const NAMES: Record<string, Language> = {
  slate: "slate",
  json: "json",
  jsonc: "script",
  rust: "rust",
  rs: "rust",
  ts: "script",
  tsx: "script",
  typescript: "script",
  js: "script",
  jsx: "script",
  javascript: "script",
  sh: "shell",
  bash: "shell",
  shell: "shell",
  diff: "diff",
  patch: "diff",
};

/** The language a Markdown code block names, when it can be colored. */
export const languageNamed = (name: string): Language | null => (Object.hasOwn(NAMES, name.toLowerCase()) ? NAMES[name.toLowerCase()] : null);

export const tokensToHtml = (tokens: Token[]): string =>
  tokens.map(([text, kind]) => (kind ? `<span class="hl-${kind}">${escapeHtml(text)}</span>` : escapeHtml(text))).join("");

export function highlightHtml(code: string, language: Language): string {
  let state = START;
  return code
    .split("\n")
    .map((line) => {
      const result = tokenizeLine(language, line, state);
      state = result.state;
      return tokensToHtml(result.tokens);
    })
    .join("\n");
}
