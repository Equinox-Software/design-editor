// Reads statements.

import { ExpressionParser } from "./expression-parser.ts";
import type { ClassDecl, Expr, Stmt } from "./syntax.ts";

export abstract class StatementParser extends ExpressionParser {
  protected abstract startsClass(): boolean;
  protected abstract classDecl(modifiers: Set<string>): ClassDecl;

  protected block(): Stmt[] {
    this.expect("{");
    const body: Stmt[] = [];
    while (!this.is("}")) body.push(...this.statement());
    this.expect("}");
    return body;
  }

  protected statement(): Stmt[] {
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

  private body(): Stmt[] {
    return this.is("{") ? this.block() : this.statement();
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

  protected variables(first: string): Array<{ name: string; init: Expr | null }> {
    const result: Array<{ name: string; init: Expr | null }> = [];
    let name = first;
    for (;;) {
      while (this.take("[")) this.expect("]");
      result.push({ name, init: this.take("=") ? this.initializer() : null });
      if (!this.take(",")) return result;
      name = this.identifier();
    }
  }
}
