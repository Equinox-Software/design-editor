// Finds the components of a file and the tree each of them returns.

import { depthAfter, isIdentChar, matchingClose, skipLiteral, skipTrivia } from "./scan.ts";
import { type JsxChild, parseExpressionChildren, parseJsxElement, treeWeight } from "./tree.ts";

interface JsxComponentSource {
  name: string;
  params: string;
  body: string;
  exported: boolean;
  tree: JsxChild[];
}

interface FunctionSource {
  params: string;
  body: string;
  /** The body of a concise arrow function is what it returns. */
  isExpression: boolean;
}

interface Declaration extends FunctionSource {
  position: number;
  name: string;
  exported: boolean;
}

/** Top-level components of a TSX/JSX file and the JSX tree they render. */
export function findJsxComponents(input: string, fallbackName = "Component"): JsxComponentSource[] {
  const source = input.replace(/^\uFEFF/, "");
  return declarationsOf(source, fallbackName).flatMap(({ name, params, body, isExpression, exported }) => {
    const tree = isExpression ? parseExpressionChildren(body) : returnedTree(body);
    return treeWeight(tree) === 0 ? [] : [{ name, params, body, exported, tree }];
  });
}

const NAMED_FUNCTION = /(^|\n)([ \t]*)(export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Z][A-Za-z0-9_$]*)\s*(?:<[^>()\n]*>)?\s*\(/g;
const ANONYMOUS_FUNCTION = /(^|\n)([ \t]*)(export)\s+default\s+(?:async\s+)?function\s*(?:<[^>()\n]*>)?\s*\(/g;
const CONSTANT = /(^|\n)([ \t]*)(export\s+)?(?:default\s+)?(?:const|let|var)\s+([A-Z][A-Za-z0-9_$]*)\s*(?::[^=\n]+)?=\s*/g;

/** The functions a component may be, in the order of the file. */
function declarationsOf(source: string, fallbackName: string): Declaration[] {
  const isTopLevel = topLevelOf(source);
  const exportedNames = exportedNamesOf(source);
  const find = (pattern: RegExp, read: (end: number) => FunctionSource | null): Declaration[] =>
    [...source.matchAll(pattern)].flatMap((match) => {
      const [all, line, indent, exported, name = fallbackName] = match;
      const position = match.index + line.length + indent.length;
      const found = isTopLevel(position) ? read(match.index + all.length) : null;
      return found ? [{ ...found, position, name, exported: Boolean(exported) || exportedNames.has(name) }] : [];
    });
  const declarations = [
    ...find(NAMED_FUNCTION, (end) => readFunction(source, end - 1)),
    ...find(ANONYMOUS_FUNCTION, (end) => readFunction(source, end - 1)),
    ...find(CONSTANT, (end) => readFunctionValue(source, end)),
  ];
  return declarations.sort((a, b) => a.position - b.position);
}

/** Tells whether a place is outside all braces. */
function topLevelOf(source: string): (index: number) => boolean {
  const nested: Array<[from: number, to: number]> = [];
  let cursor = 0;
  let depth = 0;
  let start = 0;
  while (cursor < source.length) {
    const next = skipLiteral(source, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    if (source[cursor] === "{" && (depth += 1) === 1) start = cursor;
    else if (source[cursor] === "}" && depth > 0 && (depth -= 1) === 0) nested.push([start, cursor]);
    cursor += 1;
  }
  if (depth > 0) nested.push([start, source.length]);
  return (index) => !nested.some(([from, to]) => index > from && index <= to);
}

function exportedNamesOf(source: string): Set<string> {
  const names = new Set<string>();
  for (const [, name] of source.matchAll(/\bexport\s+default\s+([A-Z][A-Za-z0-9_$]*)\s*(?:;|\n|$)/g)) names.add(name);
  for (const [, list] of source.matchAll(/\bexport\s*(?:type\s*)?\{([^}]*)\}/g)) {
    for (const item of list.split(",")) {
      const [local] = item
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/);
      if (/^[A-Z][\w$]*$/.test(local.trim())) names.add(local.trim());
    }
  }
  return names;
}

/** A function from its opening parenthesis on. */
function readFunction(source: string, open: number): FunctionSource | null {
  const close = matchingClose(source, open);
  const bodyOpen = close === -1 ? -1 : findBodyOpen(source, close + 1);
  const bodyClose = bodyOpen === -1 ? -1 : matchingClose(source, bodyOpen);
  if (bodyClose === -1) return null;
  return { params: source.slice(open + 1, close), body: source.slice(bodyOpen + 1, bodyClose), isExpression: false };
}

function findBodyOpen(source: string, from: number): number {
  let cursor = from;
  while (cursor < source.length) {
    const next = skipLiteral(source, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    if (source[cursor] === "{") return cursor;
    if (source[cursor] === ";") return -1;
    cursor += 1;
  }
  return -1;
}

/** The function a constant is set to, directly or inside memo and forwardRef. */
function readFunctionValue(source: string, start: number): FunctionSource | null {
  const cursor = skipWrappers(source, start);
  const head = /^function\b\s*(?:[A-Za-z_$][\w$]*)?\s*(?:<[^>()\n]*>)?\s*\(/.exec(source.slice(cursor));
  if (head) return readFunction(source, cursor + head[0].length - 1);
  return /^function\b/.test(source.slice(cursor)) ? null : readArrow(source, cursor);
}

function readArrow(source: string, start: number): FunctionSource | null {
  const isList = source[start] === "(";
  const end = isList ? matchingClose(source, start) + 1 : start + (/^[A-Za-z_$][\w$]*/.exec(source.slice(start))?.[0].length ?? 0);
  if (end <= start) return null;
  const params = isList ? source.slice(start + 1, end - 1) : source.slice(start, end);
  const arrow = skipTrivia(source, end);
  if (!source.startsWith("=>", arrow)) return null;
  const body = skipTrivia(source, arrow + 2);
  if (source[body] !== "{") return { params, body: source.slice(body, expressionEnd(source, body)), isExpression: true };
  const close = matchingClose(source, body);
  return close === -1 ? null : { params, body: source.slice(body + 1, close), isExpression: false };
}

function skipWrappers(source: string, start: number): number {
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
    const skipped = skipLiteral(source, cursor);
    if (skipped > cursor) {
      cursor = skipped;
      continue;
    }
    depth = depthAfter(depth, source[cursor]);
    if (depth === 0 && source[cursor] === ";") return cursor;
    if (depth === 0 && source[cursor] === "\n" && !continuesLine(source, start, cursor)) return cursor;
    cursor += 1;
  }
  return cursor;
}

/** Whether an expression goes on in the next line. */
function continuesLine(source: string, start: number, lineEnd: number): boolean {
  const before = source.slice(start, lineEnd).trimEnd();
  if (before === "" || "?:&|+-.,([{=".includes(before.at(-1)!) || before.endsWith("=>")) return true;
  const after = source.slice(lineEnd + 1).replace(/^[ \t]+/, "");
  return /^(\.|\?|:|&&|\|\||\+|-|\)|\]|\}|,)/.test(after);
}

function matchesReturn(body: string, index: number): boolean {
  if (!body.startsWith("return", index)) return false;
  const before = body[index - 1];
  return !isIdentChar(before) && before !== "." && !isIdentChar(body[index + 6]);
}

/** Of everything a body returns, the tree that shows most. */
function returnedTree(body: string): JsxChild[] {
  let best: JsxChild[] = [];
  let bestWeight = 0;
  let cursor = 0;
  while (cursor < body.length) {
    const next = skipLiteral(body, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    const start = matchesReturn(body, cursor) ? skipTrivia(body, cursor + 6) : body.length;
    const end = start < body.length && body[start] !== ";" && body[start] !== "}" ? expressionEnd(body, start) : start;
    if (end <= start) {
      cursor += 1;
      continue;
    }
    const tree = parseExpressionChildren(body.slice(start, end));
    const weight = treeWeight(tree, 2);
    if (weight > bestWeight) [best, bestWeight] = [tree, weight];
    cursor = end;
  }
  return best;
}
