// A parser for the part of Java that user interface code is written in. It
// yields a small syntax tree, which `run/` executes. A member that cannot be
// parsed is skipped, the rest of the class stays.

import { StatementParser } from "./statement-parser.ts";
import { type ClassDecl, emptyClass, type JavaFile, type Param, type Stmt } from "./syntax.ts";

class Parser extends StatementParser {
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

  protected startsClass(): boolean {
    if (this.is("@") && this.peek().text === "interface") return true;
    if (this.is("record")) return this.peek().kind === "id" && ["(", "<"].includes(this.peek(2).text);
    return (this.is("class") || this.is("interface") || this.is("enum")) && this.peek().kind === "id";
  }

  protected classDecl(modifiers: Set<string>): ClassDecl {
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

  protected classBody(decl: ClassDecl): void {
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
}

export function parseJava(source: string): JavaFile {
  return new Parser(source).file();
}
