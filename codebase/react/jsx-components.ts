// Finds the components of a file and the tree each of them returns.

import { isIdentChar, isStringStart, matchingClose, skipBlockComment, skipLineComment, skipString, skipTemplate, skipTrivia } from "./jsx-text.ts";
import { type JsxChild, parseExpressionChildren, parseJsxElement } from "./jsx-tree.ts";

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
