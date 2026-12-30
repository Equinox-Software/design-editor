// A parser for the part of Java that user interface code is written in. It
// yields a small syntax tree for java-ui.ts, which runs it. Types are only kept
// as names; a member that cannot be parsed is skipped, the rest of the class stays.

export type Expr =
  | { k: "lit"; value: string | number | boolean | null }
  | { k: "name"; name: string }
  | { k: "this" }
  | { k: "super" }
  | { k: "field"; target: Expr; name: string }
  | { k: "call"; target: Expr | null; name: string; args: Expr[] }
  | { k: "new"; type: string; args: Expr[]; body: ClassDecl | null }
  | { k: "array"; items: Expr[] }
  | { k: "index"; target: Expr; index: Expr }
  | { k: "assign"; op: string; target: Expr; value: Expr }
  | { k: "binary"; op: string; left: Expr; right: Expr }
  | { k: "unary"; op: string; value: Expr; postfix?: boolean }
  | { k: "cond"; test: Expr; yes: Expr; no: Expr }
  | { k: "lambda"; params: string[]; body: Expr | Stmt[] }
  | { k: "ref"; target: Expr; name: string }
  | { k: "class"; type: string }
  | { k: "instanceof"; value: Expr; type: string }
  | { k: "switch"; value: Expr; cases: SwitchCase[] };

export interface SwitchCase {
  /** Null is the default case. */
  labels: Expr[] | null;
  body: Stmt[];
  arrow: boolean;
}

export type Stmt =
  | { k: "expr"; expr: Expr }
  | { k: "var"; type: string; name: string; init: Expr | null }
  | { k: "block"; body: Stmt[] }
  | { k: "if"; test: Expr; yes: Stmt[]; no: Stmt[] | null }
  | { k: "for"; init: Stmt[]; test: Expr | null; step: Expr[]; body: Stmt[] }
  | { k: "each"; name: string; list: Expr; body: Stmt[] }
  | { k: "while"; test: Expr; body: Stmt[] }
  | { k: "return"; value: Expr | null }
  | { k: "break" }
  | { k: "continue" }
  | { k: "throw" }
  | { k: "try"; body: Stmt[]; last: Stmt[] };

export interface Param {
  type: string;
  name: string;
  varargs: boolean;
}

export interface MethodDecl {
  name: string;
  isStatic: boolean;
  params: Param[];
  /** Null for abstract and interface methods. */
  body: Stmt[] | null;
}

export interface FieldDecl {
  name: string;
  type: string;
  isStatic: boolean;
  init: Expr | null;
}

export interface EnumConstant {
  name: string;
  args: Expr[];
}

export interface ClassDecl {
  name: string;
  kind: "class" | "interface" | "enum" | "record";
  isAbstract: boolean;
  /** Simple name of the superclass, without type arguments. */
  parent: string | null;
  interfaces: string[];
  fields: FieldDecl[];
  methods: MethodDecl[];
  constructors: MethodDecl[];
  classes: ClassDecl[];
  constants: EnumConstant[];
}

export interface JavaFile {
  package: string;
  /** Simple name to fully qualified name. */
  imports: Map<string, string>;
  wildcards: string[];
  classes: ClassDecl[];
}

type TokenKind = "id" | "num" | "str" | "char" | "op" | "end";
interface Token {
  kind: TokenKind;
  text: string;
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", s: " ", "0": "\0" };

export function unescapeJava(text: string): string {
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

const MODIFIERS = new Set([
  "public",
  "protected",
  "private",
  "static",
  "final",
  "abstract",
  "synchronized",
  "native",
  "transient",
  "volatile",
  "strictfp",
  "default",
  "sealed",
]);
const PRIMITIVES = new Set(["int", "long", "short", "byte", "char", "boolean", "float", "double", "void"]);
const LEVELS: string[][] = [
  ["||"],
  ["&&"],
  ["|"],
  ["^"],
  ["&"],
  ["==", "!="],
  ["<", ">", "<=", ">=", "instanceof"],
  ["<<", ">>", ">>>"],
  ["+", "-"],
  ["*", "/", "%"],
];
const ASSIGNS = new Set(["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<="]);

class Parser {
  private at = 0;
  constructor(private readonly tokens: Token[]) {}

  private get token(): Token {
    return this.tokens[this.at];
  }
  private peek(offset = 1): Token {
    return this.tokens[Math.min(this.at + offset, this.tokens.length - 1)];
  }
  private is(text: string): boolean {
    return this.token.text === text && (this.token.kind === "op" || this.token.kind === "id");
  }
  private take(text: string): boolean {
    if (!this.is(text)) return false;
    this.at += 1;
    return true;
  }
  private expect(text: string): void {
    if (!this.take(text)) throw new Error(`expected "${text}" but found "${this.token.text}"`);
  }
  private identifier(): string {
    if (this.token.kind !== "id") throw new Error(`expected a name but found "${this.token.text}"`);
    return this.tokens[this.at++].text;
  }
  /** Runs a parse that may fail, going back to where it started when it does. */
  private attempt<T>(parse: () => T | null): T | null {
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

  // ---------------------------------------------------------- types

  private qualifiedName(): string {
    let name = this.identifier();
    while (this.is(".") && this.peek().kind === "id") {
      this.at += 1;
      name += `.${this.identifier()}`;
    }
    return name;
  }

  private typeArguments(): void {
    if (!this.is("<")) return;
    let depth = 0;
    do {
      if (this.is("<")) depth += 1;
      else if (this.is(">")) depth -= 1;
      else if (this.token.kind === "op" && ![",", "?", ".", "[", "]", "&", "@"].includes(this.token.text)) throw new Error("not a type");
      else if (this.token.kind !== "id" && this.token.kind !== "op") throw new Error("not a type");
      this.at += 1;
    } while (depth > 0);
  }

  private type(): string {
    this.annotations();
    let name = this.identifier();
    this.typeArguments();
    while (this.is(".") && this.peek().kind === "id") {
      this.at += 1;
      name += `.${this.identifier()}`;
      this.typeArguments();
    }
    while (this.is("[") && this.peek().text === "]") {
      this.at += 2;
      name += "[]";
    }
    return name;
  }

  private annotations(): void {
    while (this.is("@") && this.peek().text !== "interface") {
      this.at += 1;
      this.qualifiedName();
      if (this.is("(")) this.skipPair("(", ")");
    }
  }

  private modifiers(): Set<string> {
    const found = new Set<string>();
    for (;;) {
      this.annotations();
      if (this.token.kind !== "id" || !MODIFIERS.has(this.token.text)) return found;
      if (this.is("default") && [":", "->"].includes(this.peek().text)) return found;
      found.add(this.token.text);
      this.at += 1;
    }
  }

  private skipPair(open: string, close: string): void {
    let depth = 0;
    do {
      if (this.is(open)) depth += 1;
      else if (this.is(close)) depth -= 1;
      if (this.token.kind === "end") throw new Error(`unclosed "${open}"`);
      this.at += 1;
    } while (depth > 0);
  }

  // ---------------------------------------------------------- declarations

  file(): JavaFile {
    const file: JavaFile = { package: "", imports: new Map(), wildcards: [], classes: [] };
    this.attempt(() => {
      this.annotations();
      this.expect("package");
      file.package = this.qualifiedName();
      return true;
    });
    while (this.token.kind !== "end") {
      if (this.take(";")) continue;
      if (this.take("import")) {
        const isStatic = this.take("static");
        const name = this.qualifiedName();
        if (this.take(".")) {
          this.expect("*");
          if (!isStatic) file.wildcards.push(name);
        } else file.imports.set(name.slice(name.lastIndexOf(".") + 1), name);
        continue;
      }
      const modifiers = this.modifiers();
      file.classes.push(this.classDecl(modifiers));
    }
    return file;
  }

  private startsClass(): boolean {
    if (this.is("@") && this.peek().text === "interface") return true;
    if (this.is("record")) return this.peek().kind === "id" && ["(", "<"].includes(this.peek(2).text);
    return (this.is("class") || this.is("interface") || this.is("enum")) && this.peek().kind === "id";
  }

  private classDecl(modifiers: Set<string>): ClassDecl {
    this.take("@");
    const kind = this.identifier() as ClassDecl["kind"];
    const decl = emptyClass(this.identifier(), kind, modifiers.has("abstract"));
    this.typeArguments();
    if (kind === "record") {
      for (const param of this.params()) decl.fields.push({ name: param.name, type: param.type, isStatic: false, init: null });
    }
    if (this.take("extends")) {
      const parents = this.typeList();
      if (kind === "interface") decl.interfaces.push(...parents);
      else decl.parent = parents[0];
    }
    if (this.take("implements")) decl.interfaces.push(...this.typeList());
    if (this.take("permits")) this.typeList();
    this.classBody(decl);
    return decl;
  }

  private typeList(): string[] {
    const types = [this.type()];
    while (this.take(",")) types.push(this.type());
    return types;
  }

  private classBody(decl: ClassDecl): void {
    this.expect("{");
    if (decl.kind === "enum") {
      while (!this.is(";") && !this.is("}")) {
        this.annotations();
        const name = this.identifier();
        const args = this.is("(") ? this.args() : [];
        if (this.is("{")) this.skipPair("{", "}");
        decl.constants.push({ name, args });
        if (!this.take(",")) break;
      }
      this.take(";");
    }
    while (!this.is("}")) {
      if (this.token.kind === "end") throw new Error("unclosed class body");
      const start = this.at;
      try {
        this.member(decl);
      } catch {
        this.at = start;
        this.skipMember();
      }
    }
    this.expect("}");
  }

  private skipMember(): void {
    while (this.token.kind !== "end" && !this.is("}")) {
      if (this.take(";")) return;
      if (this.is("{")) {
        this.skipPair("{", "}");
        return;
      }
      this.at += 1;
    }
  }

  private member(decl: ClassDecl): void {
    if (this.take(";")) return;
    const modifiers = this.modifiers();
    const isStatic = modifiers.has("static");
    if (this.is("{")) {
      this.skipPair("{", "}");
      return;
    }
    if (this.startsClass()) {
      decl.classes.push(this.classDecl(modifiers));
      return;
    }
    this.typeArguments();
    if (this.token.text === decl.name && this.peek().text === "(") {
      this.at += 1;
      decl.constructors.push({ name: decl.name, isStatic: false, params: this.params(), body: this.methodBody() });
      return;
    }
    const type = this.type();
    const name = this.identifier();
    if (this.is("(")) {
      decl.methods.push({ name, isStatic, params: this.params(), body: this.methodBody() });
      return;
    }
    for (const variable of this.variables(name)) decl.fields.push({ ...variable, type, isStatic: isStatic || decl.kind === "interface" });
    this.expect(";");
  }

  private variables(first: string): Array<{ name: string; init: Expr | null }> {
    const result: Array<{ name: string; init: Expr | null }> = [];
    let name = first;
    for (;;) {
      while (this.take("[")) this.expect("]");
      result.push({ name, init: this.take("=") ? this.initializer() : null });
      if (!this.take(",")) return result;
      name = this.identifier();
    }
  }

  private initializer(): Expr {
    return this.is("{") ? this.arrayLiteral() : this.expression();
  }

  private arrayLiteral(): Expr {
    this.expect("{");
    const items: Expr[] = [];
    while (!this.is("}")) {
      items.push(this.initializer());
      if (!this.take(",")) break;
    }
    this.expect("}");
    return { k: "array", items };
  }

  private params(): Param[] {
    this.expect("(");
    const params: Param[] = [];
    while (!this.is(")")) {
      this.modifiers();
      const type = this.type();
      const varargs = this.take("...");
      params.push({ type, name: this.identifier(), varargs });
      while (this.take("[")) this.expect("]");
      if (!this.take(",")) break;
    }
    this.expect(")");
    return params;
  }

  private methodBody(): Stmt[] | null {
    if (this.take("throws")) this.typeList();
    if (this.take("default")) this.expression();
    if (this.take(";")) return null;
    return this.block();
  }

  // ---------------------------------------------------------- statements

  private block(): Stmt[] {
    this.expect("{");
    const body: Stmt[] = [];
    while (!this.is("}")) body.push(...this.statement());
    this.expect("}");
    return body;
  }

  private body(): Stmt[] {
    return this.is("{") ? this.block() : this.statement();
  }

  private statement(): Stmt[] {
    if (this.token.kind === "end") throw new Error("unclosed block");
    if (this.take(";")) return [];
    if (this.is("{")) return [{ k: "block", body: this.block() }];
    if (this.token.kind === "id" && this.peek().text === ":" && !this.is("default")) this.at += 2;
    if (this.token.kind === "id") {
      const parsed = this.keyword(this.token.text);
      if (parsed) return parsed;
    }
    const declared = this.declaration();
    if (declared) {
      this.expect(";");
      return declared;
    }
    const expr = this.expression();
    this.expect(";");
    return [{ k: "expr", expr }];
  }

  private keyword(word: string): Stmt[] | null {
    switch (word) {
      case "if": {
        this.at += 1;
        const test = this.parenthesized();
        const yes = this.body();
        return [{ k: "if", test, yes, no: this.take("else") ? this.body() : null }];
      }
      case "for":
        this.at += 1;
        return [this.forLoop()];
      case "while": {
        this.at += 1;
        const test = this.parenthesized();
        return [{ k: "while", test, body: this.body() }];
      }
      case "do": {
        this.at += 1;
        const body = this.body();
        this.expect("while");
        this.parenthesized();
        this.expect(";");
        return [{ k: "block", body }];
      }
      case "return":
      case "yield": {
        if (word === "yield" && ["=", ".", "("].includes(this.peek().text)) return null;
        this.at += 1;
        const value = this.is(";") ? null : this.expression();
        this.expect(";");
        return [{ k: "return", value }];
      }
      case "break":
      case "continue":
        this.at += 1;
        if (this.token.kind === "id") this.at += 1;
        this.expect(";");
        return [{ k: word }];
      case "throw":
        this.at += 1;
        this.expression();
        this.expect(";");
        return [{ k: "throw" }];
      case "assert":
        while (!this.take(";")) this.at += 1;
        return [];
      case "synchronized":
        this.at += 1;
        this.parenthesized();
        return [{ k: "block", body: this.block() }];
      case "try":
        this.at += 1;
        return [this.tryStatement()];
      case "switch": {
        const value = this.expression();
        this.take(";");
        return [{ k: "expr", expr: value }];
      }
      default:
        return null;
    }
  }

  private forLoop(): Stmt {
    this.expect("(");
    const each = this.attempt(() => {
      this.modifiers();
      this.type();
      const name = this.identifier();
      return this.take(":") ? name : null;
    });
    if (each !== null) {
      const list = this.expression();
      this.expect(")");
      return { k: "each", name: each, list, body: this.body() };
    }
    let init: Stmt[] = [];
    if (!this.is(";")) init = this.declaration() ?? this.expressions(";").map((expr) => ({ k: "expr", expr }));
    this.expect(";");
    const test = this.is(";") ? null : this.expression();
    this.expect(";");
    const step = this.expressions(")");
    this.expect(")");
    return { k: "for", init, test, step, body: this.body() };
  }

  private expressions(end: string): Expr[] {
    const list: Expr[] = [];
    while (!this.is(end)) {
      list.push(this.expression());
      if (!this.take(",")) break;
    }
    return list;
  }

  private tryStatement(): Stmt {
    const body: Stmt[] = [];
    if (this.take("(")) {
      while (!this.is(")")) {
        body.push(...(this.declaration() ?? [{ k: "expr" as const, expr: this.expression() }]));
        if (!this.take(";")) break;
      }
      this.expect(")");
    }
    body.push(...this.block());
    while (this.take("catch")) {
      this.skipPair("(", ")");
      this.block();
    }
    return { k: "try", body, last: this.take("finally") ? this.block() : [] };
  }

  private declaration(): Stmt[] | null {
    return this.attempt(() => {
      const modifiers = this.modifiers();
      if (this.startsClass()) {
        this.classDecl(modifiers);
        this.at -= 1;
        this.tokens[this.at] = { kind: "op", text: ";" };
        return [];
      }
      const type = this.type();
      if (this.token.kind !== "id" || !["=", ";", ",", "["].includes(this.peek().text)) return null;
      return this.variables(this.identifier()).map((variable) => ({ k: "var" as const, type, ...variable }));
    });
  }

  private parenthesized(): Expr {
    this.expect("(");
    const expr = this.expression();
    this.expect(")");
    return expr;
  }

  // ---------------------------------------------------------- expressions

  private expression(): Expr {
    const lambda = this.lambda();
    if (lambda) return lambda;
    const left = this.binary(0);
    if (this.take("?")) {
      const yes = this.expression();
      this.expect(":");
      return { k: "cond", test: left, yes, no: this.expression() };
    }
    if (this.token.kind === "op" && ASSIGNS.has(this.token.text)) {
      const op = this.token.text;
      this.at += 1;
      return { k: "assign", op, target: left, value: this.initializer() };
    }
    return left;
  }

  private lambda(): Expr | null {
    if (this.token.kind === "id" && this.peek().text === "->") {
      const params = [this.identifier()];
      this.at += 1;
      return { k: "lambda", params, body: this.is("{") ? this.block() : this.expression() };
    }
    if (!this.is("(")) return null;
    let depth = 0;
    let end = this.at;
    for (; end < this.tokens.length; end += 1) {
      const { kind, text } = this.tokens[end];
      if (kind !== "op") continue;
      if (text === "(") depth += 1;
      else if (text === ")" && (depth -= 1) === 0) break;
    }
    if (this.tokens[end + 1]?.text !== "->") return null;
    const params: string[] = [];
    for (let index = this.at + 1; index < end; index += 1) {
      if (this.tokens[index].kind === "id" && [",", ")"].includes(this.tokens[index + 1].text)) params.push(this.tokens[index].text);
    }
    this.at = end + 2;
    return { k: "lambda", params, body: this.is("{") ? this.block() : this.expression() };
  }

  /** ">" is always one token, so that nested type arguments close; shifts are put together here. */
  private operator(): string {
    if (this.token.kind === "str" || this.token.kind === "char") return "";
    if (this.is(">") && this.peek().text === ">") return this.peek(2).text === ">" ? ">>>" : ">>";
    return this.token.text;
  }

  private binary(level: number): Expr {
    if (level === LEVELS.length) return this.unary();
    let left = this.binary(level + 1);
    for (let op = this.operator(); LEVELS[level].includes(op); op = this.operator()) {
      this.at += op === ">>" ? 2 : op === ">>>" ? 3 : 1;
      if (op === "instanceof") {
        this.take("final");
        left = { k: "instanceof", value: left, type: this.type() };
        if (this.token.kind === "id") this.at += 1;
      } else left = { k: "binary", op, left, right: this.binary(level + 1) };
    }
    return left;
  }

  private unary(): Expr {
    if (this.token.kind === "op" && ["!", "-", "+", "~", "++", "--"].includes(this.token.text)) {
      const op = this.token.text;
      this.at += 1;
      return { k: "unary", op, value: this.unary() };
    }
    if (this.is("(")) {
      const cast = this.attempt(() => {
        this.at += 1;
        const type = this.type();
        while (this.take("&")) this.type();
        this.expect(")");
        const { kind, text } = this.token;
        const starts = kind !== "op" || ["(", "!", "~"].includes(text);
        if (!(PRIMITIVES.has(type) || (starts && text !== "instanceof" && kind !== "end"))) return null;
        return this.lambda() ?? this.unary();
      });
      if (cast) return cast;
    }
    return this.postfix(this.primary());
  }

  private args(): Expr[] {
    this.expect("(");
    const args = this.expressions(")");
    this.expect(")");
    return args;
  }

  private postfix(start: Expr): Expr {
    let expr = start;
    for (;;) {
      if (this.take(".")) {
        this.typeArguments();
        if (this.is("new")) {
          expr = this.primary();
          continue;
        }
        if (this.take("this")) {
          expr = { k: "this" };
          continue;
        }
        if (this.take("super")) {
          expr = { k: "super" };
          continue;
        }
        if (this.take("class")) {
          expr = { k: "class", type: typeName(expr) };
          continue;
        }
        const name = this.identifier();
        expr = this.is("(") ? { k: "call", target: expr, name, args: this.args() } : { k: "field", target: expr, name };
      } else if (this.is("[") && this.peek().text !== "]") {
        this.at += 1;
        expr = { k: "index", target: expr, index: this.expression() };
        this.expect("]");
      } else if (this.is("[")) {
        this.at += 2;
      } else if (this.take("::")) {
        expr = { k: "ref", target: expr, name: this.identifier() };
      } else if (this.is("++") || this.is("--")) {
        expr = { k: "unary", op: this.token.text, value: expr, postfix: true };
        this.at += 1;
      } else if (this.is("<")) {
        const generic = this.attempt(() => {
          this.typeArguments();
          return this.is("::") ? true : null;
        });
        if (!generic) return expr;
      } else return expr;
    }
  }

  private primary(): Expr {
    const { kind, text } = this.token;
    if (kind === "str" || kind === "char") {
      this.at += 1;
      return { k: "lit", value: text };
    }
    if (kind === "num") {
      this.at += 1;
      const digits = text.replace(/_/g, "");
      return { k: "lit", value: /^0[xXbB]/.test(digits) ? Number(digits.replace(/[lL]$/, "")) : Number.parseFloat(digits) };
    }
    if (this.is("(")) return this.parenthesized();
    if (kind !== "id") throw new Error(`unexpected "${text}"`);
    this.at += 1;
    switch (text) {
      case "true":
      case "false":
        return { k: "lit", value: text === "true" };
      case "null":
        return { k: "lit", value: null };
      case "this":
        return this.is("(") ? { k: "call", target: null, name: "this", args: this.args() } : { k: "this" };
      case "super":
        return this.is("(") ? { k: "call", target: null, name: "super", args: this.args() } : { k: "super" };
      case "new":
        return this.creation();
      case "switch":
        return this.switchExpression();
      default:
        return this.is("(") ? { k: "call", target: null, name: text, args: this.args() } : { k: "name", name: text };
    }
  }

  private creation(): Expr {
    this.annotations();
    let type = this.identifier();
    this.typeArguments();
    while (this.take(".")) {
      type += `.${this.identifier()}`;
      this.typeArguments();
    }
    if (this.is("[")) {
      while (this.take("[")) {
        if (!this.is("]")) this.expression();
        this.expect("]");
      }
      return this.is("{") ? this.arrayLiteral() : { k: "array", items: [] };
    }
    const args = this.args();
    if (!this.is("{")) return { k: "new", type, args, body: null };
    const body = emptyClass(type, "class", false);
    body.parent = type;
    this.classBody(body);
    return { k: "new", type, args, body };
  }

  private switchExpression(): Expr {
    const value = this.parenthesized();
    const cases: SwitchCase[] = [];
    this.expect("{");
    while (!this.take("}")) {
      let labels: Expr[] | null = null;
      if (!this.take("default")) {
        this.expect("case");
        labels = [];
        do {
          if (this.take("default")) labels.push({ k: "lit", value: null });
          else labels.push(this.binary(0));
        } while (this.take(","));
      }
      if (this.take("->")) {
        let body: Stmt[];
        if (this.is("{")) body = this.block();
        else if (this.is("throw")) body = this.statement();
        else {
          body = [{ k: "return", value: this.expression() }];
          this.expect(";");
        }
        cases.push({ labels, body, arrow: true });
        continue;
      }
      this.expect(":");
      const body: Stmt[] = [];
      while (!this.is("case") && !this.is("}") && !(this.is("default") && [":", "->"].includes(this.peek().text))) body.push(...this.statement());
      cases.push({ labels, body, arrow: false });
    }
    return { k: "switch", value, cases };
  }
}

function emptyClass(name: string, kind: ClassDecl["kind"], isAbstract: boolean): ClassDecl {
  return { name, kind, isAbstract, parent: null, interfaces: [], fields: [], methods: [], constructors: [], classes: [], constants: [] };
}

function typeName(expr: Expr): string {
  if (expr.k === "name") return expr.name;
  return expr.k === "field" ? `${typeName(expr.target)}.${expr.name}` : "";
}

export function parseJava(source: string): JavaFile {
  return new Parser(tokenize(source)).file();
}
