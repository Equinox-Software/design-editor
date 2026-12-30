// Walks through JavaScript text without a parser: strings, comments, brackets and operators.

export function isIdentChar(char: string | undefined): boolean {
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

export function skipString(source: string, index: number): number {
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
      const close = matchingClose(source, cursor + 1);
      if (close === -1) return source.length;
      cursor = close + 1;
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

/** The end of the string, template or comment that starts here; the same place when none does. */
export function skipLiteral(source: string, index: number): number {
  const char = source[index];
  if (char === '"' || char === "'") return isStringStart(source, index) ? skipString(source, index) : index;
  if (char === "`") return skipTemplate(source, index);
  if (char !== "/") return index;
  if (source[index + 1] === "/") return skipLineComment(source, index);
  return source[index + 1] === "*" ? skipBlockComment(source, index) : index;
}

export function skipTrivia(source: string, index: number): number {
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

const CLOSING: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/** The bracket that closes the one at a place, or -1. */
export function matchingClose(text: string, openIndex: number): number {
  const open = text[openIndex];
  const close = CLOSING[open];
  if (!close) return -1;
  let depth = 0;
  let cursor = openIndex;
  while (cursor < text.length) {
    const next = skipLiteral(text, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    if (text[cursor] === open) depth += 1;
    else if (text[cursor] === close && (depth -= 1) === 0) return cursor;
    cursor += 1;
  }
  return -1;
}

/** How many brackets are open after a character. */
export function depthAfter(depth: number, char: string): number {
  if (char === "(" || char === "[" || char === "{") return depth + 1;
  return char === ")" || char === "]" || char === "}" ? Math.max(0, depth - 1) : depth;
}

/** The first of some operators outside all brackets. One at the start belongs to the operand behind it. */
export function findOperator(text: string, operators: string[]): { index: number; operator: string } | null {
  let depth = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const next = skipLiteral(text, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    depth = depthAfter(depth, text[cursor]);
    const operator = depth === 0 && cursor > 0 ? operators.find((entry) => text.startsWith(entry, cursor)) : undefined;
    if (operator !== undefined) return { index: cursor, operator };
    cursor += 1;
  }
  return null;
}

/** Splits a text at a separator that stands outside all brackets. */
export function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const next = skipLiteral(text, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    depth = depthAfter(depth, text[cursor]);
    if (depth === 0 && text.startsWith(separator, cursor)) {
      parts.push(text.slice(start, cursor));
      cursor += separator.length;
      start = cursor;
    } else cursor += 1;
  }
  parts.push(text.slice(start));
  return parts;
}

/** The two branches of a `? :` outside all brackets. */
export function splitTernary(text: string): { whenTrue: string; whenFalse: string } | null {
  let depth = 0;
  let question = -1;
  let nested = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const next = skipLiteral(text, cursor);
    if (next > cursor) {
      cursor = next;
      continue;
    }
    const char = text[cursor];
    depth = depthAfter(depth, char);
    if (depth === 0 && char === "?" && text[cursor + 1] !== "?" && text[cursor + 1] !== ".") {
      if (question === -1) question = cursor;
      else nested += 1;
    } else if (depth === 0 && char === ":" && question !== -1) {
      if (nested === 0) return { whenTrue: text.slice(question + 1, cursor).trim(), whenFalse: text.slice(cursor + 1).trim() };
      nested -= 1;
    }
    cursor += 1;
  }
  return null;
}
