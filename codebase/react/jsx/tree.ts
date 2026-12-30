// A small, forgiving JSX reader: enough of the syntax to find JSX trees, their
// attributes and embedded expressions, without a full TypeScript parser.
// Nothing here knows about design layers - it only produces a JSX tree.

import { decodeEntities, isOnlyComments, readText, stripOuterComments, stripParens } from "./literals.ts";
import { readMessageCall } from "./messages.ts";
import { findOperator, matchingClose, skipLiteral, skipTrivia, splitTernary, splitTopLevel } from "./scan.ts";

export type JsxValue =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "boolean"; value: boolean }
  | { kind: "message"; key: string; defaultMessage?: string }
  | { kind: "ident"; name: string }
  | { kind: "jsx"; node: JsxElement }
  | { kind: "raw"; text: string };

interface JsxText {
  kind: "text";
  value: string;
}

interface JsxExpr {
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

/** A primitive JSX expression value, without parsing component calls. */
export function classifyValue(raw: string): JsxValue {
  const text = stripParens(stripOuterComments(raw));
  if (!text) return { kind: "raw", text: "" };
  const literal = readText(text);
  if (literal !== null) return { kind: "string", value: literal };
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return { kind: "number", value: Number(text) };
  if (text === "true" || text === "false") return { kind: "boolean", value: text === "true" };
  const message = readMessageCall(text);
  if (message) return { kind: "message", ...message };
  if (text.startsWith("<")) {
    const element = parseJsxElement(text, 0);
    if (element && text.slice(element.end).trim() === "") return { kind: "jsx", node: element.node };
  }
  if (/^[A-Za-z_$][\w$]*$/.test(text)) return { kind: "ident", name: text };
  return { kind: "raw", text };
}

export function parseExpressionChildren(raw: string, depth = 0): JsxChild[] {
  if (depth > 8) return [];
  if (isOnlyComments(raw)) return [];
  const text = stripParens(stripOuterComments(raw));
  if (!text) return [];
  const literal = readText(text);
  if (literal !== null) return [{ kind: "text", value: literal }];
  if (text.startsWith("/*") || text.startsWith("//")) return [];

  const ternary = splitTernary(text);
  if (ternary) {
    const whenTrue = parseExpressionChildren(ternary.whenTrue, depth + 1);
    const whenFalse = parseExpressionChildren(ternary.whenFalse, depth + 1);
    if (whenTrue.length === 0) return whenFalse;
    if (whenFalse.length === 0) return whenTrue;
    return treeWeight(whenFalse) > treeWeight(whenTrue) ? whenFalse : whenTrue;
  }

  const logical = findOperator(text, ["&&", "||", "??"]);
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
  if (value.kind !== "raw") return [{ kind: "expr", value }];
  const joined = readConcatenation(text);
  return joined ? [{ kind: "text", value: joined }] : [];
}

/** Joins the texts of `"a" + b`; names stay as placeholders. */
function readConcatenation(text: string): string | null {
  const parts = splitTopLevel(text, "+").map((part) => stripParens(part.trim()));
  if (parts.length < 2) return null;
  const literals = parts.map(readText);
  if (literals.every((literal) => literal === null)) return null;
  const joined = parts.map((part, index) => literals[index] ?? (/^[A-Za-z_$][\w$]*$/.test(part) ? `{${part}}` : null));
  return joined.includes(null) ? null : joined.join("");
}

/** How much a tree shows; an element may count for more than a text. */
export function treeWeight(children: JsxChild[], elementWeight = 1): number {
  return children.reduce((weight, child) => {
    if (child.kind === "element") return weight + elementWeight + treeWeight(child.children, elementWeight);
    return weight + (child.kind === "text" && !child.value.trim() ? 0 : 1);
  }, 0);
}

/** Whether a "<" opens an element here, rather than comparing two values. */
function opensElement(text: string, index: number): boolean {
  if (text[index] !== "<" || text[index + 1] === "/" || text[index + 1] === "=") return false;
  const before = text.slice(0, index).trimEnd();
  return before === "" || "([{,;:?!&|=>".includes(before.at(-1)!) || /\breturn$/.test(before.slice(-6));
}

function extractJsxElements(text: string, depth: number): JsxChild[] {
  const found: JsxChild[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const next = skipLiteral(text, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    const parsed = opensElement(text, cursor) ? parseJsxElement(text, cursor) : null;
    if (!parsed) {
      cursor += 1;
      continue;
    }
    found.push(parsed.node);
    cursor = parsed.end;
    if (found.length >= 24 || depth > 5) return found;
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
      const close = matchingClose(source, cursor);
      if (close === -1) break;
      children.push(...parseExpressionChildren(source.slice(cursor + 1, close)));
      cursor = close + 1;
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
  if (source[start + 1] === ">") {
    const { children, end } = parseChildren(source, start + 2, "");
    return { node: { kind: "element", tag: "", fragment: true, attrs: {}, children }, end };
  }
  const tag = /^[A-Za-z_$][\w$.:-]*/.exec(source.slice(start + 1))?.[0];
  const head = tag ? parseAttributes(source, start + 1 + tag.length) : null;
  if (!tag || !head) return null;
  const { children, end } = head.isSelfClosing ? { children: [], end: head.end } : parseChildren(source, head.end, tag);
  return { node: { kind: "element", tag, fragment: false, attrs: head.attrs, children }, end };
}

/** Reads up to the end of an opening tag; null when it has none. */
function parseAttributes(source: string, start: number): { attrs: JsxElement["attrs"]; isSelfClosing: boolean; end: number } | null {
  const attrs: JsxElement["attrs"] = {};
  let cursor = skipTrivia(source, start);
  while (cursor < source.length) {
    if (source[cursor] === ">") return { attrs, isSelfClosing: false, end: cursor + 1 };
    if (source.startsWith("/>", cursor)) return { attrs, isSelfClosing: true, end: cursor + 2 };
    if (source[cursor] === "{") {
      const close = matchingClose(source, cursor);
      if (close === -1) return null;
      cursor = skipTrivia(source, close + 1);
      continue;
    }
    const name = /^[A-Za-z_$][\w$:.-]*/.exec(source.slice(cursor))?.[0];
    if (!name) {
      cursor = skipTrivia(source, cursor + 1);
      continue;
    }
    cursor = skipTrivia(source, cursor + name.length);
    if (source[cursor] === "=") {
      const given = parseAttributeValue(source, skipTrivia(source, cursor + 1));
      if (!given) return null;
      if (given.value) attrs[name] = given.value;
      cursor = skipTrivia(source, given.end);
    } else attrs[name] = { kind: "boolean", value: true };
  }
  return null;
}

function parseAttributeValue(source: string, start: number): { value?: JsxValue; end: number } | null {
  const quote = source[start];
  if (quote === "{") {
    const close = matchingClose(source, start);
    return close === -1 ? null : { value: classifyValue(source.slice(start + 1, close)), end: close + 1 };
  }
  if (quote !== '"' && quote !== "'") return { end: start };
  let end = start + 1;
  while (end < source.length && source[end] !== quote) end += source[end] === "\\" && end + 1 < source.length ? 2 : 1;
  const text = source.slice(start + 1, end).replace(/\\(["'\\])/g, "$1");
  return { value: { kind: "string", value: decodeEntities(text) }, end: end + 1 };
}
