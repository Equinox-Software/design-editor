// Reading JavaScript text without a parser: strings, comments, brackets and operators.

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

export function isIdentChar(char: string | undefined): boolean {
  return char !== undefined && /[\w$]/.test(char);
}

/** Whether a quote starts a JS string, rather than an apostrophe in JSX text. */
export function isStringStart(source: string, index: number): boolean {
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

export function skipTemplate(source: string, index: number): number {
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

export function skipLineComment(source: string, index: number): number {
  const end = source.indexOf("\n", index);
  return end === -1 ? source.length : end;
}

export function skipBlockComment(source: string, index: number): number {
  const end = source.indexOf("*/", index + 2);
  return end === -1 ? source.length : end + 2;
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

export function readBraces(source: string, openIndex: number): { close: number; end: number } | null {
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

export function isOnlyComments(text: string): boolean {
  let cursor = 0;
  while (cursor < text.length) {
    cursor = skipTrivia(text, cursor);
    if (cursor >= text.length) return true;
    if (text[cursor] === ";" && text.slice(cursor).trim() === ";") return true;
    return false;
  }
  return true;
}

export function unescapeString(raw: string, quote: string): string {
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

export function stripOuterComments(text: string): string {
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

export function matchingClose(text: string, openIndex: number): number {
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

export function stripParens(text: string): string {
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
export function splitTernary(text: string): { condition: string; whenTrue: string; whenFalse: string } | null {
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
