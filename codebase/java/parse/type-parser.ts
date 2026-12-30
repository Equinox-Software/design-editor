// Reads the names of types with everything Java allows around them.

import { TokenReader } from "./tokens.ts";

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

export class TypeParser extends TokenReader {
  protected qualifiedName(): string {
    let name = this.identifier();
    while (this.is(".") && this.peek().kind === "id") {
      this.at += 1;
      name += `.${this.identifier()}`;
    }
    return name;
  }

  protected typeArguments(): void {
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

  protected type(): string {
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

  protected typeList(): string[] {
    const types = [this.type()];
    while (this.take(",")) types.push(this.type());
    return types;
  }

  protected annotations(): void {
    while (this.is("@") && this.peek().text !== "interface") {
      this.at += 1;
      this.qualifiedName();
      if (this.is("(")) this.skipPair("(", ")");
    }
  }

  protected modifiers(): Set<string> {
    const found = new Set<string>();
    for (;;) {
      this.annotations();
      if (this.token.kind !== "id" || !MODIFIERS.has(this.token.text)) return found;
      if (this.is("default") && [":", "->"].includes(this.peek().text)) return found;
      found.add(this.token.text);
      this.at += 1;
    }
  }
}
