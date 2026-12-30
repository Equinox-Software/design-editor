// Reads expressions. Lambdas, switches and anonymous classes hold statements
// and members, which the parsers built on this one read.

import { type ClassDecl, emptyClass, type Expr, type Stmt, type SwitchCase } from "./syntax.ts";
import { TypeParser } from "./type-parser.ts";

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

function typeName(expr: Expr): string {
  if (expr.k === "name") return expr.name;
  return expr.k === "field" ? `${typeName(expr.target)}.${expr.name}` : "";
}

export abstract class ExpressionParser extends TypeParser {
  protected abstract block(): Stmt[];
  protected abstract statement(): Stmt[];
  protected abstract classBody(decl: ClassDecl): void;

  protected expression(): Expr {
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

  protected expressions(end: string): Expr[] {
    const list: Expr[] = [];
    while (!this.is(end)) {
      list.push(this.expression());
      if (!this.take(",")) break;
    }
    return list;
  }

  protected parenthesized(): Expr {
    this.expect("(");
    const expr = this.expression();
    this.expect(")");
    return expr;
  }

  protected args(): Expr[] {
    this.expect("(");
    const args = this.expressions(")");
    this.expect(")");
    return args;
  }

  protected initializer(): Expr {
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
