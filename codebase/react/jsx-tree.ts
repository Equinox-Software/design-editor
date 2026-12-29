// Reads JSX and the values in its braces into a tree.

import {
  decodeEntities,
  isOnlyComments,
  isStringStart,
  matchingClose,
  readBraces,
  readStaticTemplate,
  readStringLiteral,
  skipBlockComment,
  skipLineComment,
  skipString,
  skipTemplate,
  skipTrivia,
  splitTernary,
  stripOuterComments,
  stripParens,
  unescapeString,
} from "./jsx-text.ts";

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

export function parseObject(text: string): Record<string, unknown> | null {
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

export function parseExpressionChildren(raw: string, depth = 0): JsxChild[] {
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

export function parseJsxElement(source: string, start: number): ParsedElement | null {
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
