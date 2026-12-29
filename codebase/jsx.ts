// A small, forgiving TSX/JSX reader: enough of the syntax to find JSX trees,
// their attributes and embedded expressions, without a full TypeScript parser.
// Nothing here knows about design layers - it only produces a JSX tree.

export type JsxValue =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "boolean"; value: boolean }
  | { kind: "message"; key: string; defaultMessage?: string }
  | { kind: "ident"; name: string }
  | { kind: "jsx"; node: JsxElement }
  | { kind: "raw"; text: string };

export interface JsxText {
  kind: "text";
  value: string;
}

export interface JsxExpr {
  kind: "expr";
  value: JsxValue;
}

export interface JsxElement {
  kind: "element";
  tag: string;
  fragment: boolean;
  attrs: Record<string, JsxValue>;
  children: JsxChild[];
}

export type JsxChild = JsxElement | JsxText | JsxExpr;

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

function isIdentChar(char: string | undefined): boolean {
  return char !== undefined && /[\w$]/.test(char);
}

/** Whether a quote starts a JS string, rather than an apostrophe in JSX text. */
function isStringStart(source: string, index: number): boolean {
  let previous = index - 1;
  while (previous >= 0 && /\s/.test(source[previous])) previous -= 1;
  if (previous < 0) return true;
  const char = source[previous];
  if (isIdentChar(char) || char === ")" || char === "]" || char === "}" || char === "'" || char === '"' || char === "`") return false;
  return true;
}

function skipString(source: string, index: number): number {
  const quote = source[index];
  let cursor = index + 1;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === "\\") {
      cursor += 2;
      continue;
    }
    if (char === quote) return cursor + 1;
    if (char === "\n" && quote !== "`") return cursor;
    cursor += 1;
  }
  return cursor;
}

function skipTemplate(source: string, index: number): number {
  let cursor = index + 1;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === "\\") {
      cursor += 2;
      continue;
    }
    if (char === "`") return cursor + 1;
    if (char === "$" && source[cursor + 1] === "{") {
      const brace = readBraces(source, cursor + 1);
      if (!brace) return source.length;
      cursor = brace.end;
      continue;
    }
    cursor += 1;
  }
  return cursor;
}

function skipLineComment(source: string, index: number): number {
  const end = source.indexOf("\n", index);
  return end === -1 ? source.length : end;
}

function skipBlockComment(source: string, index: number): number {
  const end = source.indexOf("*/", index + 2);
  return end === -1 ? source.length : end + 2;
}

function skipTrivia(source: string, index: number): number {
  let cursor = index;
  while (cursor < source.length) {
    if (/\s/.test(source[cursor])) {
      cursor += 1;
      continue;
    }
    if (source[cursor] === "/" && source[cursor + 1] === "/") {
      cursor = skipLineComment(source, cursor);
      continue;
    }
    if (source[cursor] === "/" && source[cursor + 1] === "*") {
      cursor = skipBlockComment(source, cursor);
      continue;
    }
    break;
  }
  return cursor;
}

function readBraces(source: string, openIndex: number): { close: number; end: number } | null {
  if (source[openIndex] !== "{") return null;
  let depth = 0;
  let cursor = openIndex;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(source, cursor)) {
        cursor = skipString(source, cursor);
        continue;
      }
      cursor += 1;
      continue;
    }
    if (char === "`") {
      cursor = skipTemplate(source, cursor);
      continue;
    }
    if (char === "/" && source[cursor + 1] === "/") {
      cursor = skipLineComment(source, cursor);
      continue;
    }
    if (char === "/" && source[cursor + 1] === "*") {
      cursor = skipBlockComment(source, cursor);
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return { close: cursor, end: cursor + 1 };
    }
    cursor += 1;
  }
  return null;
}

function isOnlyComments(text: string): boolean {
  let cursor = 0;
  while (cursor < text.length) {
    cursor = skipTrivia(text, cursor);
    if (cursor >= text.length) return true;
    if (text[cursor] === ";" && text.slice(cursor).trim() === ";") return true;
    return false;
  }
  return true;
}

function unescapeString(raw: string, quote: string): string {
  let out = "";
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (char !== "\\" || index + 1 >= raw.length) {
      out += char;
      continue;
    }
    const next = raw[++index];
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "b") out += "\b";
    else if (next === "f") out += "\f";
    else if (next === "v") out += "\v";
    else if (next === "0") out += "\0";
    else if (next === "\n") out += "";
    else if (next === "x" && /^[0-9a-f]{2}$/i.test(raw.slice(index + 1, index + 3))) {
      out += String.fromCharCode(Number.parseInt(raw.slice(index + 1, index + 3), 16));
      index += 2;
    } else if (next === "u" && raw[index + 1] === "{") {
      const close = raw.indexOf("}", index + 2);
      if (close !== -1) {
        const code = Number.parseInt(raw.slice(index + 2, close), 16);
        if (Number.isFinite(code)) out += String.fromCodePoint(code);
        index = close;
      }
    } else if (next === "u" && /^[0-9a-f]{4}$/i.test(raw.slice(index + 1, index + 5))) {
      out += String.fromCharCode(Number.parseInt(raw.slice(index + 1, index + 5), 16));
      index += 4;
    } else out += next === quote ? quote : next;
  }
  return out;
}

export function readStringLiteral(text: string): string | null {
  if (text.length < 2) return null;
  const quote = text[0];
  if (quote !== '"' && quote !== "'") return null;
  if (text[text.length - 1] !== quote) return null;
  let cursor = 1;
  while (cursor < text.length - 1) {
    if (text[cursor] === "\\") cursor += 2;
    else if (text[cursor] === quote) return null;
    else cursor += 1;
  }
  return unescapeString(text.slice(1, -1), quote);
}

export function readStaticTemplate(text: string): string | null {
  if (text.length < 2 || !text.startsWith("`") || !text.endsWith("`")) return null;
  for (let cursor = 1; cursor < text.length - 1; cursor += 1) {
    if (text[cursor] === "\\") {
      cursor += 1;
      continue;
    }
    if (text[cursor] === "$" && text[cursor + 1] === "{") return null;
  }
  return unescapeString(text.slice(1, -1), "`");
}

function stripOuterComments(text: string): string {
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

function matchingClose(text: string, openIndex: number): number {
  const open = text[openIndex];
  const close = open === "(" ? ")" : open === "[" ? "]" : open === "{" ? "}" : "";
  if (!close) return -1;
  let depth = 0;
  let cursor = openIndex;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(text, cursor)) {
        cursor = skipString(text, cursor);
        continue;
      }
      cursor += 1;
      continue;
    }
    if (char === "`") {
      cursor = skipTemplate(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "/") {
      cursor = skipLineComment(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "*") {
      cursor = skipBlockComment(text, cursor);
      continue;
    }
    if (char === open) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return cursor;
    }
    cursor += 1;
  }
  return -1;
}

function stripParens(text: string): string {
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

/** Finds the matching `:` to a top-level `?` and returns the two branches. */
function splitTernary(text: string): { condition: string; whenTrue: string; whenFalse: string } | null {
  let depth = 0;
  let question = -1;
  let nested = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(text, cursor)) {
        cursor = skipString(text, cursor);
        continue;
      }
      cursor += 1;
      continue;
    }
    if (char === "`") {
      cursor = skipTemplate(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "/") {
      cursor = skipLineComment(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "*") {
      cursor = skipBlockComment(text, cursor);
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1);
    if (depth === 0) {
      if (char === "?" && text[cursor + 1] !== "?" && text[cursor + 1] !== ".") {
        if (question === -1) question = cursor;
        else nested += 1;
      } else if (char === ":" && question !== -1) {
        if (nested > 0) nested -= 1;
        else {
          return {
            condition: text.slice(0, question).trim(),
            whenTrue: text.slice(question + 1, cursor).trim(),
            whenFalse: text.slice(cursor + 1).trim(),
          };
        }
      }
    }
    cursor += 1;
  }
  return null;
}

function findTopLevelOperator(text: string, operators: string[]): { index: number; operator: string } | null {
  let depth = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(text, cursor)) {
        cursor = skipString(text, cursor);
        continue;
      }
      cursor += 1;
      continue;
    }
    if (char === "`") {
      cursor = skipTemplate(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "/") {
      cursor = skipLineComment(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "*") {
      cursor = skipBlockComment(text, cursor);
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1);
    if (depth === 0) {
      for (const operator of operators) {
        if (text.startsWith(operator, cursor)) {
          // A leading unary ! or operator at the start is not a split point.
          if (cursor === 0) continue;
          return { index: cursor, operator };
        }
      }
    }
    cursor += 1;
  }
  return null;
}

function parseObjectField(raw: string): string | null {
  const text = raw.trim();
  if (text.startsWith("{") && text.endsWith("}")) return null;
  return text;
}

function extractMessage(text: string): JsxValue | null {
  const call = text.match(/^(?:\$?t|translate)\(\s*/);
  if (call) {
    const cursor = call[0].length;
    const quote = text[cursor];
    if (quote !== '"' && quote !== "'") return null;
    const end = skipString(text, cursor);
    const key = readStringLiteral(text.slice(cursor, end));
    if (key === null) return null;
    const rest = text.slice(end).trim();
    let defaultMessage: string | undefined;
    if (rest.startsWith(",")) {
      const argument = stripOuterComments(rest.slice(1)).trim();
      if (argument.startsWith("{")) {
        const object = parseObject(argument);
        if (object) {
          const fallback = object.defaultValue ?? object.defaultMessage;
          if (typeof fallback === "string") defaultMessage = fallback;
        } else {
          const match = argument.match(/(?:defaultValue|defaultMessage)\s*:\s*(['"])((?:\\.|(?!\1)[\s\S])*)\1/);
          if (match) defaultMessage = unescapeString(match[2], match[1]);
        }
      } else if (argument.startsWith('"') || argument.startsWith("'")) {
        const quoteMark = argument[0];
        const closing = findStringEnd(argument, 0, quoteMark);
        if (closing !== -1) defaultMessage = readStringLiteral(argument.slice(0, closing + 1)) ?? undefined;
      }
    }
    if (!/^(?:,\s*[\s\S]*)?\)$/.test(rest)) return null;
    return defaultMessage === undefined ? { kind: "message", key } : { kind: "message", key, defaultMessage };
  }
  const format = text.match(/^(?:intl\.)?formatMessage\(\s*([\s\S]*)\)$/);
  if (format) {
    const argument = stripParens(format[1]);
    const object = parseObject(argument);
    if (!object) return null;
    const key = object.id;
    if (typeof key !== "string") return null;
    const fallback = object.defaultMessage;
    return typeof fallback === "string" ? { kind: "message", key, defaultMessage: fallback } : { kind: "message", key };
  }
  return null;
}

function findStringEnd(text: string, start: number, quote: string): number {
  let cursor = start + 1;
  while (cursor < text.length) {
    if (text[cursor] === "\\") cursor += 2;
    else if (text[cursor] === quote) return cursor;
    else cursor += 1;
  }
  return -1;
}

/** Splits `{ a: 1, b: "x" }` (with or without outer braces) at its top level. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(text, cursor)) {
        cursor = skipString(text, cursor);
        continue;
      }
      cursor += 1;
      continue;
    }
    if (char === "`") {
      cursor = skipTemplate(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "/") {
      cursor = skipLineComment(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "*") {
      cursor = skipBlockComment(text, cursor);
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1);
    if (depth === 0 && text.startsWith(separator, cursor)) {
      parts.push(text.slice(start, cursor));
      cursor += separator.length;
      start = cursor;
      continue;
    }
    cursor += 1;
  }
  parts.push(text.slice(start));
  return parts;
}

function parseObject(text: string): Record<string, unknown> | null {
  let value = text.trim();
  if (value.startsWith("{")) {
    const close = matchingClose(value, 0);
    if (close === -1) return null;
    if (value.slice(close + 1).trim() !== "") return null;
    value = value.slice(1, close);
  }
  const out: Record<string, unknown> = {};
  for (const part of splitTopLevel(value, ",")) {
    const piece = part.trim();
    if (!piece) continue;
    const colon = findTopLevelOperator(piece, [":"]);
    if (!colon) continue;
    let key = piece.slice(0, colon.index).trim();
    if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = readStringLiteral(key) ?? key;
    if (!/^[A-Za-z_$][\w$]*$/.test(key)) continue;
    const rawValue = piece.slice(colon.index + 1).trim();
    const stringValue = readStringLiteral(rawValue);
    if (stringValue !== null) out[key] = stringValue;
    else if (/^-?\d+(?:\.\d+)?$/.test(rawValue)) out[key] = Number(rawValue);
    else if (rawValue === "true" || rawValue === "false") out[key] = rawValue === "true";
    else if (rawValue === "null" || rawValue === "undefined") out[key] = null;
    else out[key] = parseObjectField(rawValue);
  }
  return out;
}

/** Literal entries of an object expression such as sx or style, as raw strings. */
export function readObjectExpression(raw: string): Record<string, string> | null {
  let value = raw.trim();
  if (value.startsWith("{")) {
    const close = matchingClose(value, 0);
    if (close === -1) return null;
    value = value.slice(1, close);
  }
  const out: Record<string, string> = {};
  for (const part of splitTopLevel(value, ",")) {
    const piece = part.trim();
    if (!piece) continue;
    const colon = findTopLevelOperator(piece, [":"]);
    if (!colon) continue;
    let key = piece.slice(0, colon.index).trim();
    if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = readStringLiteral(key) ?? key;
    if (!/^[A-Za-z_$][\w$-]*$/.test(key)) continue;
    out[key] = piece.slice(colon.index + 1).trim();
  }
  return out;
}

/** A primitive JSX expression value, without parsing component calls. */
export function classifyValue(raw: string): JsxValue {
  const text = stripParens(stripOuterComments(raw));
  if (!text) return { kind: "raw", text: "" };
  const stringValue = readStringLiteral(text);
  if (stringValue !== null) return { kind: "string", value: stringValue };
  const template = readStaticTemplate(text);
  if (template !== null) return { kind: "string", value: template };
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return { kind: "number", value: Number(text) };
  if (text === "true" || text === "false") return { kind: "boolean", value: text === "true" };
  const message = extractMessage(text);
  if (message) return message;
  if (text.startsWith("<")) {
    const element = parseJsxElement(text, 0);
    if (element && text.slice(element.end).trim() === "") return { kind: "jsx", node: element.node };
  }
  if (/^[A-Za-z_$][\w$]*$/.test(text)) return { kind: "ident", name: text };
  return { kind: "raw", text };
}

function parseExpressionChildren(raw: string, depth = 0): JsxChild[] {
  if (depth > 8) return [];
  const original = raw;
  if (isOnlyComments(original)) return [];
  const text = stripParens(stripOuterComments(original));
  if (!text) return [];
  const stringValue = readStringLiteral(text);
  if (stringValue !== null) return [{ kind: "text", value: stringValue }];
  const template = readStaticTemplate(text);
  if (template !== null) return [{ kind: "text", value: template }];
  if (text.startsWith("/*") || text.startsWith("//")) return [];

  const ternary = splitTernary(text);
  if (ternary) {
    const whenTrue = parseExpressionChildren(ternary.whenTrue, depth + 1);
    const whenFalse = parseExpressionChildren(ternary.whenFalse, depth + 1);
    if (whenTrue.length === 0) return whenFalse;
    if (whenFalse.length === 0) return whenTrue;
    return childWeight(whenFalse) > childWeight(whenTrue) ? whenFalse : whenTrue;
  }

  const logical = findTopLevelOperator(text, ["&&", "||", "??"]);
  if (logical) {
    const left = text.slice(0, logical.index).trim();
    const right = text.slice(logical.index + logical.operator.length).trim();
    if (logical.operator === "&&") return parseExpressionChildren(right, depth + 1);
    const fallbackRight = parseExpressionChildren(right, depth + 1);
    if (fallbackRight.length > 0) return fallbackRight;
    return parseExpressionChildren(left, depth + 1);
  }

  if (text.startsWith("<")) {
    const element = parseJsxElement(text, 0);
    if (element && text.slice(element.end).trim() === "") return [element.node];
  }

  const elements = extractJsxElements(text, depth);
  if (elements.length > 0) return elements;

  const value = classifyValue(text);
  if (value.kind === "raw") {
    const stringParts = extractStringConcat(text);
    if (stringParts) return [{ kind: "text", value: stringParts }];
    return [];
  }
  return [{ kind: "expr", value }];
}

function extractStringConcat(text: string): string | null {
  if (!text.includes("+")) return null;
  const parts = splitTopLevel(text, "+").map((part) => stripParens(part.trim()));
  if (parts.length < 2) return null;
  let result = "";
  let foundString = false;
  for (const part of parts) {
    const literal = readStringLiteral(part) ?? readStaticTemplate(part);
    if (literal !== null) {
      foundString = true;
      result += literal;
    } else if (/^[A-Za-z_$][\w$]*$/.test(part)) {
      result += `{${part}}`;
    } else {
      return null;
    }
  }
  return foundString ? result : null;
}

function childWeight(children: JsxChild[]): number {
  let weight = 0;
  for (const child of children) {
    if (child.kind === "element") {
      weight += 1 + childWeight(child.children);
    } else if (child.kind === "text" && child.value.trim()) weight += 1;
    else if (child.kind === "expr") weight += 1;
  }
  return weight;
}

function extractJsxElements(text: string, depth: number): JsxChild[] {
  const found: JsxChild[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(text, cursor)) {
        cursor = skipString(text, cursor);
        continue;
      }
      cursor += 1;
      continue;
    }
    if (char === "`") {
      cursor = skipTemplate(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "/") {
      cursor = skipLineComment(text, cursor);
      continue;
    }
    if (char === "/" && text[cursor + 1] === "*") {
      cursor = skipBlockComment(text, cursor);
      continue;
    }
    if (char === "<" && text[cursor + 1] !== "/" && text[cursor + 1] !== "=") {
      let previous = cursor - 1;
      while (previous >= 0 && /\s/.test(text[previous])) previous -= 1;
      const before = previous < 0 ? "" : text[previous];
      const beforeWord = previous + 1 >= 4 ? text.slice(Math.max(0, previous - 5), previous + 1) : "";
      const allowed = previous < 0 || "([{,;:?!&|=>".includes(before) || /\breturn$/.test(beforeWord);
      if (allowed) {
        const parsed = parseJsxElement(text, cursor);
        if (parsed) {
          found.push(parsed.node);
          cursor = parsed.end;
          if (found.length >= 24 || depth > 5) return found;
          continue;
        }
      }
    }
    cursor += 1;
  }
  return found;
}

interface ParsedElement {
  node: JsxElement;
  end: number;
}

function parseChildren(source: string, start: number, tag: string): { children: JsxChild[]; end: number } {
  const children: JsxChild[] = [];
  let cursor = start;
  while (cursor < source.length) {
    if (source[cursor] === "<") {
      if (source[cursor + 1] === "/") {
        const close = /^<\/\s*([A-Za-z_$][\w$.:-]*)?\s*>/.exec(source.slice(cursor));
        if (close) {
          const closeTag = close[1] ?? "";
          if (closeTag === tag || closeTag === "") {
            if (tag === "" || closeTag.toLowerCase() === tag.toLowerCase()) return { children, end: cursor + close[0].length };
          }
          // A mismatched close tag belongs to an outer element.
          return { children, end: cursor };
        }
        children.push({ kind: "text", value: "<" });
        cursor += 1;
        continue;
      }
      const child = parseJsxElement(source, cursor);
      if (child) {
        children.push(child.node);
        cursor = child.end;
        continue;
      }
      children.push({ kind: "text", value: "<" });
      cursor += 1;
      continue;
    }
    if (source[cursor] === "{") {
      const brace = readBraces(source, cursor);
      if (!brace) break;
      children.push(...parseExpressionChildren(source.slice(cursor + 1, brace.close)));
      cursor = brace.end;
      continue;
    }
    let end = cursor;
    while (end < source.length && source[end] !== "<" && source[end] !== "{") end += 1;
    const value = decodeEntities(source.slice(cursor, end));
    if (value) children.push({ kind: "text", value });
    cursor = end;
  }
  return { children, end: cursor };
}

function parseJsxElement(source: string, start: number): ParsedElement | null {
  if (source[start] !== "<") return null;
  let cursor = start + 1;
  if (source[cursor] === ">") {
    const { children, end } = parseChildren(source, cursor + 1, "");
    return { node: { kind: "element", tag: "", fragment: true, attrs: {}, children }, end };
  }
  const tagMatch = /^[A-Za-z_$][\w$.:-]*/.exec(source.slice(cursor));
  if (!tagMatch) return null;
  const tag = tagMatch[0];
  cursor += tag.length;
  const attrs: Record<string, JsxValue> = {};
  let selfClosing = false;
  let closed = false;
  while (cursor < source.length) {
    cursor = skipTrivia(source, cursor);
    if (cursor >= source.length) break;
    const char = source[cursor];
    if (char === ">") {
      cursor += 1;
      closed = true;
      break;
    }
    if (char === "/" && source[cursor + 1] === ">") {
      cursor += 2;
      selfClosing = true;
      closed = true;
      break;
    }
    if (char === "{") {
      const brace = readBraces(source, cursor);
      if (!brace) return null;
      cursor = brace.end;
      continue;
    }
    const nameMatch = /^[A-Za-z_$][\w$:.-]*/.exec(source.slice(cursor));
    if (!nameMatch) {
      cursor += 1;
      continue;
    }
    const name = nameMatch[0];
    cursor += name.length;
    cursor = skipTrivia(source, cursor);
    if (source[cursor] === "=") {
      cursor += 1;
      cursor = skipTrivia(source, cursor);
      if (source[cursor] === '"' || source[cursor] === "'") {
        const quote = source[cursor];
        let end = cursor + 1;
        while (end < source.length && source[end] !== quote) {
          if (source[end] === "\\" && end + 1 < source.length) end += 1;
          end += 1;
        }
        const raw = source.slice(cursor + 1, end);
        attrs[name] = { kind: "string", value: decodeEntities(raw.replace(/\\(["'\\])/g, "$1")) };
        cursor = end + 1;
      } else if (source[cursor] === "{") {
        const brace = readBraces(source, cursor);
        if (!brace) return null;
        attrs[name] = classifyValue(source.slice(cursor + 1, brace.close));
        cursor = brace.end;
      }
    } else {
      attrs[name] = { kind: "boolean", value: true };
    }
  }
  if (!closed && cursor >= source.length) {
    // Self-closing at the very end still counts as an element.
    return null;
  }
  if (selfClosing) return { node: { kind: "element", tag, fragment: false, attrs, children: [] }, end: cursor };
  const { children, end } = parseChildren(source, cursor, tag);
  return { node: { kind: "element", tag, fragment: false, attrs, children }, end };
}

/** Parses one JSX element starting at `position` of `source`. */
export function parseJsxElementAt(source: string, position: number): { node: JsxElement; end: number } | null {
  return parseJsxElement(source, position);
}

/** Parses an expression that returns JSX (a return value, arrow body or prop value). */
export function parseJsxExpression(raw: string): JsxChild[] {
  return parseExpressionChildren(raw);
}

/** Reads the children of a JSX element written directly in `raw`. */
export function parseJsxChildren(raw: string): JsxChild[] {
  const expression = parseExpressionChildren(raw);
  if (expression.length === 1 && expression[0].kind === "element") return expression[0].children;
  return expression;
}

export { parseObject };

// ------------------------------------------------------------ component discovery

export interface JsxComponentSource {
  name: string;
  params: string;
  body: string;
  /** True for a concise arrow component whose body is a returned expression. */
  expression: boolean;
  exported: boolean;
  tree: JsxChild[];
}

function depthMap(source: string): Int32Array {
  const depths = new Int32Array(source.length + 1);
  let depth = 0;
  let cursor = 0;
  while (cursor < source.length) {
    const char = source[cursor];
    depths[cursor] = depth;
    if (char === '"' || char === "'") {
      if (isStringStart(source, cursor)) {
        const end = skipString(source, cursor);
        for (let index = cursor + 1; index < end && index < source.length; index += 1) depths[index] = depth;
        cursor = end;
        continue;
      }
    } else if (char === "`") {
      const end = skipTemplate(source, cursor);
      for (let index = cursor + 1; index < end && index < source.length; index += 1) depths[index] = depth;
      cursor = end;
      continue;
    } else if (char === "/" && source[cursor + 1] === "/") {
      const end = skipLineComment(source, cursor);
      for (let index = cursor; index < end && index < source.length; index += 1) depths[index] = depth;
      cursor = end;
      continue;
    } else if (char === "/" && source[cursor + 1] === "*") {
      const end = skipBlockComment(source, cursor);
      for (let index = cursor; index < end && index < source.length; index += 1) depths[index] = depth;
      cursor = end;
      continue;
    } else if (char === "{") depth += 1;
    else if (char === "}") depth = Math.max(0, depth - 1);
    cursor += 1;
  }
  depths[source.length] = depth;
  return depths;
}

function treeWeight(children: JsxChild[]): number {
  let weight = 0;
  for (const child of children) {
    if (child.kind === "element") weight += 2 + treeWeight(child.children);
    else if (child.kind === "text" && child.value.trim()) weight += 1;
    else if (child.kind === "expr") weight += 1;
  }
  return weight;
}

function findBodyOpen(source: string, from: number): number {
  let cursor = from;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(source, cursor)) {
        cursor = skipString(source, cursor);
        continue;
      }
    } else if (char === "`") {
      cursor = skipTemplate(source, cursor);
      continue;
    } else if (char === "/" && source[cursor + 1] === "/") {
      cursor = skipLineComment(source, cursor);
      continue;
    } else if (char === "/" && source[cursor + 1] === "*") {
      cursor = skipBlockComment(source, cursor);
      continue;
    } else if (char === "{") return cursor;
    else if (char === ";") return -1;
    cursor += 1;
  }
  return -1;
}

function expressionEnd(source: string, start: number): number {
  if (source[start] === "<") {
    const parsed = parseJsxElement(source, start);
    if (parsed) return parsed.end;
  }
  if (source[start] === "(") {
    const close = matchingClose(source, start);
    if (close !== -1) return close + 1;
  }
  let depth = 0;
  let cursor = start;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(source, cursor)) {
        cursor = skipString(source, cursor);
        continue;
      }
    } else if (char === "`") {
      cursor = skipTemplate(source, cursor);
      continue;
    } else if (char === "/" && source[cursor + 1] === "/") {
      cursor = skipLineComment(source, cursor);
      continue;
    } else if (char === "/" && source[cursor + 1] === "*") {
      cursor = skipBlockComment(source, cursor);
      continue;
    } else if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1);
    if (depth === 0 && char === ";") return cursor;
    if (depth === 0 && char === "\n") {
      let previous = cursor - 1;
      while (previous >= start && /\s/.test(source[previous])) previous -= 1;
      const before = previous >= start ? source[previous] : "";
      let next = cursor + 1;
      while (next < source.length && /[ \t]/.test(source[next])) next += 1;
      const after = source.slice(next, next + 2);
      const continuesBefore =
        "?:&|+-.,([{=".includes(before) ||
        source
          .slice(Math.max(start, cursor - 2), cursor)
          .trimEnd()
          .endsWith("=>");
      const continuesAfter = /^(\.|\?|:|&&|\|\||\+|-|\)|\]|\}|,)/.test(after);
      if (!continuesBefore && !continuesAfter) return cursor;
    }
    cursor += 1;
  }
  return cursor;
}

function matchesReturn(body: string, index: number): boolean {
  if (!body.startsWith("return", index)) return false;
  const before = index > 0 ? body[index - 1] : "";
  const after = body[index + 6] ?? "";
  if (isIdentChar(before) || isIdentChar(after) || before === ".") return false;
  return true;
}

function returnTrees(body: string): JsxChild[][] {
  const trees: JsxChild[][] = [];
  let cursor = 0;
  while (cursor < body.length) {
    const char = body[cursor];
    if (char === '"' || char === "'") {
      if (isStringStart(body, cursor)) {
        cursor = skipString(body, cursor);
        continue;
      }
    } else if (char === "`") {
      cursor = skipTemplate(body, cursor);
      continue;
    } else if (char === "/" && body[cursor + 1] === "/") {
      cursor = skipLineComment(body, cursor);
      continue;
    } else if (char === "/" && body[cursor + 1] === "*") {
      cursor = skipBlockComment(body, cursor);
      continue;
    }
    if (matchesReturn(body, cursor)) {
      const start = skipTrivia(body, cursor + 6);
      if (start < body.length && body[start] !== ";" && body[start] !== "}") {
        const end = expressionEnd(body, start);
        if (end > start) {
          const raw = body.slice(start, end);
          const children = parseExpressionChildren(raw);
          if (children.length > 0) trees.push(children);
          cursor = end;
          continue;
        }
      }
    }
    cursor += 1;
  }
  return trees;
}

function bestTree(trees: JsxChild[][]): JsxChild[] {
  let best: JsxChild[] = [];
  let bestWeight = 0;
  for (const tree of trees) {
    const weight = treeWeight(tree);
    if (weight > bestWeight) {
      best = tree;
      bestWeight = weight;
    }
  }
  return best;
}

function unwrapComponent(source: string, start: number): number {
  let cursor = skipTrivia(source, start);
  for (let depth = 0; depth < 3; depth += 1) {
    if (/^async\b/.test(source.slice(cursor))) {
      cursor = skipTrivia(source, cursor + 5);
      continue;
    }
    const wrapper = /^(?:React\.)?(?:memo|forwardRef)\s*(?:<[^>()\n]*>)?\s*\(\s*/.exec(source.slice(cursor));
    if (wrapper) {
      cursor = skipTrivia(source, cursor + wrapper[0].length);
      continue;
    }
    break;
  }
  return cursor;
}

function parseArrowComponent(source: string, rhsStart: number): { params: string; body: string; expression: boolean } | null {
  const cursor = unwrapComponent(source, rhsStart);
  if (/^function\b/.test(source.slice(cursor))) {
    const head = /^(?:async\s+)?function\b\s*(?:[A-Za-z_$][\w$]*)?\s*(?:<[^>()\n]*>)?\s*\(/.exec(source.slice(cursor));
    if (!head) return null;
    const paramOpen = cursor + head[0].length - 1;
    const paramClose = matchingClose(source, paramOpen);
    if (paramClose === -1) return null;
    const bodyOpen = findBodyOpen(source, paramClose + 1);
    if (bodyOpen === -1) return null;
    const bodyClose = matchingClose(source, bodyOpen);
    if (bodyClose === -1) return null;
    return { params: source.slice(paramOpen + 1, paramClose), body: source.slice(bodyOpen + 1, bodyClose), expression: false };
  }
  let params: string;
  let afterParams: number;
  if (source[cursor] === "(") {
    const close = matchingClose(source, cursor);
    if (close === -1) return null;
    params = source.slice(cursor + 1, close);
    afterParams = skipTrivia(source, close + 1);
  } else {
    const identifier = /^[A-Za-z_$][\w$]*/.exec(source.slice(cursor));
    if (!identifier) return null;
    params = identifier[0];
    afterParams = skipTrivia(source, cursor + identifier[0].length);
  }
  if (!source.startsWith("=>", afterParams)) return null;
  const bodyStart = skipTrivia(source, afterParams + 2);
  if (source[bodyStart] === "{") {
    const bodyClose = matchingClose(source, bodyStart);
    if (bodyClose === -1) return null;
    return { params, body: source.slice(bodyStart + 1, bodyClose), expression: false };
  }
  const end = expressionEnd(source, bodyStart);
  return { params, body: source.slice(bodyStart, end), expression: true };
}

/** Top-level exported components of a TSX/JSX file and the JSX tree they render. */
export function findJsxComponents(sourceInput: string, fallbackName = "Component"): JsxComponentSource[] {
  const source = sourceInput.replace(/^\uFEFF/, "");
  const depths = depthMap(source);
  const exportedNames = new Set<string>();
  for (const match of source.matchAll(/\bexport\s+default\s+([A-Z][A-Za-z0-9_$]*)\s*(?:;|\n|$)/g)) exportedNames.add(match[1]);
  for (const match of source.matchAll(/\bexport\s*(?:type\s*)?\{([^}]*)\}/g)) {
    for (const item of match[1].split(",")) {
      const piece = item.trim().replace(/^type\s+/, "");
      if (!piece) continue;
      const local = piece.split(/\s+as\s+/)[0].trim();
      if (/^[A-Z][\w$]*$/.test(local)) exportedNames.add(local);
    }
  }

  interface Declaration {
    position: number;
    name: string;
    params: string;
    body: string;
    expression: boolean;
    exported: boolean;
  }
  const declarations: Declaration[] = [];
  const push = (declaration: Declaration): void => {
    if (declarations.some((entry) => entry.position === declaration.position)) return;
    declarations.push(declaration);
  };

  const functionPattern = /(^|\n)([ \t]*)(export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Z][A-Za-z0-9_$]*)\s*(?:<[^>()\n]*>)?\s*\(/g;
  for (const match of source.matchAll(functionPattern)) {
    const declarationPos = match.index + match[1].length + match[2].length;
    if (depths[declarationPos] !== 0) continue;
    const paramOpen = match.index + match[0].length - 1;
    const paramClose = matchingClose(source, paramOpen);
    if (paramClose === -1) continue;
    const bodyOpen = findBodyOpen(source, paramClose + 1);
    if (bodyOpen === -1) continue;
    const bodyClose = matchingClose(source, bodyOpen);
    if (bodyClose === -1) continue;
    const exported = Boolean(match[3]) || exportedNames.has(match[4]);
    push({
      position: declarationPos,
      name: match[4],
      params: source.slice(paramOpen + 1, paramClose),
      body: source.slice(bodyOpen + 1, bodyClose),
      expression: false,
      exported,
    });
  }

  const anonymousPattern = /(^|\n)([ \t]*)export\s+default\s+(?:async\s+)?function\s*(?:<[^>()\n]*>)?\s*\(/g;
  for (const match of source.matchAll(anonymousPattern)) {
    const declarationPos = match.index + match[1].length + match[2].length;
    if (depths[declarationPos] !== 0) continue;
    const paramOpen = match.index + match[0].length - 1;
    const paramClose = matchingClose(source, paramOpen);
    if (paramClose === -1) continue;
    const bodyOpen = findBodyOpen(source, paramClose + 1);
    if (bodyOpen === -1) continue;
    const bodyClose = matchingClose(source, bodyOpen);
    if (bodyClose === -1) continue;
    push({
      position: declarationPos,
      name: fallbackName,
      params: source.slice(paramOpen + 1, paramClose),
      body: source.slice(bodyOpen + 1, bodyClose),
      expression: false,
      exported: true,
    });
  }

  const constPattern = /(^|\n)([ \t]*)(export\s+)?(?:default\s+)?(?:const|let|var)\s+([A-Z][A-Za-z0-9_$]*)\s*(?::[^=\n]+)?=\s*/g;
  for (const match of source.matchAll(constPattern)) {
    const declarationPos = match.index + match[1].length + match[2].length;
    if (depths[declarationPos] !== 0) continue;
    const rhsStart = match.index + match[0].length;
    const parsed = parseArrowComponent(source, rhsStart);
    if (!parsed) continue;
    const exported = Boolean(match[3]) || exportedNames.has(match[4]);
    push({ position: declarationPos, name: match[4], params: parsed.params, body: parsed.body, expression: parsed.expression, exported });
  }

  declarations.sort((a, b) => a.position - b.position);
  const components: JsxComponentSource[] = [];
  for (const declaration of declarations) {
    const tree = declaration.expression ? parseExpressionChildren(declaration.body) : bestTree(returnTrees(declaration.body));
    if (treeWeight(tree) === 0) continue;
    components.push({
      name: declaration.name,
      params: declaration.params,
      body: declaration.body,
      expression: declaration.expression,
      exported: declaration.exported,
      tree,
    });
  }
  return components;
}
