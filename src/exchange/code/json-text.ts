// Checks and tidies up JSON, reading on past its mistakes.

import { type Selection, PAIRS, INDENT } from "./text-edit.ts";
import { type Problem, withLines } from "./problems.ts";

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

interface JsonItem {
  key?: string;
  value: JsonValue;
}

type JsonValue = { text: string } | { open: "{" | "["; items: JsonItem[] };

/** Reads JSON on past mistakes, so that all of them can be shown at once. */
class JsonReader {
  readonly found: Array<Omit<Problem, "line">> = [];
  private readonly tokens: JsonToken[];
  private at = 0;

  constructor(text: string) {
    this.tokens = jsonTokens(text);
  }

  read(): JsonValue | null {
    const value = this.tokens.length > 0 ? this.readValue() : null;
    if (!this.isAtEnd()) this.report(this.tokens[this.at], "Nothing may follow the end of the JSON");
    return value;
  }

  private isAtEnd(): boolean {
    return this.at >= this.tokens.length;
  }

  private report({ start, end }: Selection, message: string, severity: Problem["severity"] = "error"): void {
    this.found.push({ start, end: Math.max(end, start + 1), message, severity });
  }

  /** The last character that was read, where something is missing. */
  private last(): Selection {
    const { end } = this.tokens[this.at - 1] ?? { end: 0 };
    return { start: Math.max(0, end - 1), end };
  }

  private isSign(...signs: string[]): boolean {
    const token = this.tokens[this.at];
    return token?.kind === "sign" && signs.includes(token.text);
  }

  private skip(sign: string): boolean {
    const isThere = this.isSign(sign);
    if (isThere) this.at += 1;
    return isThere;
  }

  private readValue(): JsonValue {
    if (this.isSign("{", "[")) return this.readContainer();
    const token = this.tokens[this.at];
    this.at += 1;
    const mistake = mistakeIn(token);
    if (mistake) this.report(token, mistake);
    // A comment stands for nothing, so the value is still to come.
    const isComment = token.kind === "bad" && token.text.startsWith("/");
    return isComment && !this.isAtEnd() ? this.readValue() : { text: token.text };
  }

  private readContainer(): JsonValue {
    const opening = this.tokens[this.at];
    const open = opening.text as "{" | "[";
    const close = PAIRS[open];
    const items: JsonItem[] = [];
    const keys = new Set<string>();
    this.at += 1;
    while (!this.isAtEnd()) {
      if (this.skip(close)) return { open, items };
      if (this.isSign("}", "]")) {
        this.report(this.tokens[this.at], `Expected ${close} to close the ${open}, not ${this.tokens[this.at].text}`);
        this.at += 1;
        return { open, items };
      }
      if (this.isSign(",")) {
        this.report(this.tokens[this.at], "There is nothing before this comma");
        this.at += 1;
        continue;
      }
      const item = this.readItem(open === "{" ? this.readKey(keys) : undefined);
      if (!item) continue;
      items.push(item);
      if (this.skip(",")) {
        if (this.isSign(close)) this.report(this.last(), `Remove this comma: ${close} follows`);
      } else if (!this.isAtEnd() && !this.isSign("}", "]")) this.report(this.last(), "Missing comma after this");
    }
    this.report(opening, `This ${open} is never closed`);
    return { open, items };
  }

  /** The value of a key, or of a place in a list; null when the key has none. */
  private readItem(key: string | undefined): JsonItem | null {
    if (key === undefined) return { value: this.readValue() };
    if (!this.skip(":")) this.report(this.last(), `Missing ":" after ${key}`);
    if (!this.isAtEnd() && !this.isSign(",", "}")) return { key, value: this.readValue() };
    this.report(this.last(), `Missing value of ${key}`);
    this.skip(",");
    return null;
  }

  private readKey(keys: Set<string>): string {
    const token = this.tokens[this.at];
    this.at += 1;
    if (token.kind !== "text") {
      const isName = token.kind === "word" || token.text.startsWith("'");
      this.report(token, isName ? `Keys need double quotes: "${token.text.replace(/^'|'$/g, "")}"` : `Expected a key in double quotes, not ${token.text}`);
      return token.text;
    }
    if (keys.has(token.text)) this.report(token, `${token.text} is there twice; only the last one counts`, "warning");
    keys.add(token.text);
    return token.text;
  }
}

/** What is wrong with a token that stands where a value belongs. */
function mistakeIn({ kind, text }: JsonToken): string | null {
  if (kind === "sign") return `Expected a value, not ${text}`;
  if (kind === "text") return /\\(?:[^"\\/bfnrtu]|u(?![\da-fA-F]{4}))/.test(text) ? 'Unknown escape: write a backslash as "\\\\"' : null;
  if (kind === "word") {
    if (["true", "false", "null"].includes(text)) return null;
    if (/^(?:true|false)$/i.test(text)) return `Use ${text.toLowerCase()} here`;
    return /^(?:null|none|undefined)$/i.test(text) ? "Use null here" : "Texts need double quotes";
  }
  if (kind === "number") return null;
  if (text.startsWith("/")) return "JSON has no comments";
  if (text.startsWith("'")) return "Texts need double quotes, not single ones";
  return text.startsWith('"') ? "This text is never closed" : `${text} does not belong here`;
}

function readJson(text: string): { value: JsonValue | null; problems: Problem[] } {
  const reader = new JsonReader(text);
  const value = reader.read();
  return { value, problems: withLines(text, reader.found) };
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
