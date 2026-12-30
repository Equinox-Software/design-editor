// Splits Java source into tokens and walks through them.

type TokenKind = "id" | "num" | "str" | "char" | "op" | "end";
interface Token {
  kind: TokenKind;
  text: string;
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", s: " ", "0": "\0" };

function unescapeJava(text: string): string {
  return text.replace(/\\(?:u+([0-9a-fA-F]{4})|([\s\S]))/g, (_all, hex: string | undefined, char: string) =>
    hex ? String.fromCharCode(Number.parseInt(hex, 16)) : (ESCAPES[char] ?? char),
  );
}

const TOKEN =
  /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|("""[\s\S]*?""")|("(?:[^"\\\n]|\\.)*")|('(?:[^'\\]|\\u+[0-9a-fA-F]{4}|\\.)')|(0[xX][0-9a-fA-F_]+[lL]?|0[bB][01_]+[lL]?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?[fFdDlL]?)|([\p{L}_$][\p{L}\p{N}_$]*)|(->|::|\.\.\.|\+\+|--|&&|\|\||[=!<>+\-*/%&|^]=|<<=|<<|[\s\S])/uy;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  for (let match = TOKEN.exec(source); match; match = TOKEN.exec(source)) {
    const [, block, text, char, number, id, op] = match;
    if (block !== undefined) tokens.push({ kind: "str", text: unescapeJava(block.slice(3, -3).replace(/^[ \t]*\n/, "")) });
    else if (text !== undefined) tokens.push({ kind: "str", text: unescapeJava(text.slice(1, -1)) });
    else if (char !== undefined) tokens.push({ kind: "char", text: unescapeJava(char.slice(1, -1)) });
    else if (number !== undefined) tokens.push({ kind: "num", text: number });
    else if (id !== undefined) tokens.push({ kind: "id", text: id });
    else if (op !== undefined) tokens.push({ kind: "op", text: op });
  }
  tokens.push({ kind: "end", text: "" });
  return tokens;
}

/** The place in the tokens a parser has come to. */
export class TokenReader {
  protected at = 0;
  protected readonly tokens: Token[];

  constructor(source: string) {
    this.tokens = tokenize(source);
  }

  protected get token(): Token {
    return this.tokens[this.at];
  }

  protected peek(offset = 1): Token {
    return this.tokens[Math.min(this.at + offset, this.tokens.length - 1)];
  }

  protected is(text: string): boolean {
    return this.token.text === text && (this.token.kind === "op" || this.token.kind === "id");
  }

  protected take(text: string): boolean {
    if (!this.is(text)) return false;
    this.at += 1;
    return true;
  }

  protected expect(text: string): void {
    if (!this.take(text)) throw new Error(`expected "${text}" but found "${this.token.text}"`);
  }

  protected identifier(): string {
    if (this.token.kind !== "id") throw new Error(`expected a name but found "${this.token.text}"`);
    return this.tokens[this.at++].text;
  }

  /** Runs a parse that may fail, going back to where it started when it does. */
  protected attempt<T>(parse: () => T | null): T | null {
    const start = this.at;
    try {
      const result = parse();
      if (result !== null) return result;
    } catch {
      // Not this construct; the caller tries the next one.
    }
    this.at = start;
    return null;
  }

  protected skipPair(open: string, close: string): void {
    let depth = 0;
    do {
      if (this.is(open)) depth += 1;
      else if (this.is(close)) depth -= 1;
      if (this.token.kind === "end") throw new Error(`unclosed "${open}"`);
      this.at += 1;
    } while (depth > 0);
  }
}
