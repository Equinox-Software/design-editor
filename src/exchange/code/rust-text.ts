// Names and string literals of Rust.

const RUST_KEYWORDS = new Set([
  "as",
  "async",
  "await",
  "break",
  "const",
  "continue",
  "crate",
  "dyn",
  "else",
  "enum",
  "extern",
  "false",
  "fn",
  "for",
  "if",
  "impl",
  "in",
  "let",
  "loop",
  "match",
  "mod",
  "move",
  "mut",
  "pub",
  "ref",
  "return",
  "self",
  "static",
  "struct",
  "super",
  "trait",
  "true",
  "type",
  "unsafe",
  "use",
  "where",
  "while",
]);

/** A valid Rust identifier in snake_case, never a keyword. */
export function snakeCase(name: string, fallback = "screen"): string {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  let out = spaced
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase())
    .join("_");
  if (!out) out = fallback;
  if (/^[0-9]/.test(out)) out = `_${out}`;
  if (RUST_KEYWORDS.has(out)) out = `${out}_ui`;
  return out;
}

/** A Rust string literal, escaped the way Rust reads it back. */
export function rustString(text: string): string {
  let out = '"';
  for (const char of text) {
    if (char === '"') out += '\\"';
    else if (char === "\\") out += "\\\\";
    else if (char === "\n") out += "\\n";
    else if (char === "\t") out += "\\t";
    else if (char === "\r") out += "\\r";
    else if (char < " ") out += `\\u{${(char.codePointAt(0) ?? 0).toString(16)}}`;
    else out += char;
  }
  return `${out}"`;
}

export function stringLiteral(text: string): string | null {
  const match = /"((?:[^"\\]|\\.)*)"/.exec(text);
  if (!match) return null;
  return match[1].replace(/\\(u\{([0-9a-f]+)\}|.)/gi, (_all, code: string, hex?: string) => {
    if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
    if (code === "n") return "\n";
    if (code === "t") return "\t";
    if (code === "r") return "\r";
    return code;
  });
}
