// Finds the pages a tap leads to.

import { type Expr, lastName } from "../parse/syntax.ts";
import type { JavaClasses } from "./classes.ts";
import type { JavaSources } from "./sources.ts";
import { type ClassInfo, Lambda, Obj, type Scope, type Value } from "./values.ts";

/** Pages whose class is named by the code a tap runs, followed through the page and its business objects. */
export function linkedPages(classes: JavaClasses, sources: JavaSources, listener: Value): string[] {
  if (!(listener instanceof Lambda) && !(listener instanceof Obj)) return [];
  const found = new Set<string>();
  const seen = new Set<unknown>();
  const captured = new Set<string>();
  for (let scope: Scope | null = listener instanceof Lambda ? listener.scope : (listener.scope ?? null); scope; scope = scope.parent) {
    for (const value of scope.names.values()) if (value instanceof Obj && value.constant !== null) captured.add(value.constant);
  }
  const follow = (code: unknown, cls: ClassInfo, depth: number): void => {
    if (code === null || typeof code !== "object" || depth > 6) return;
    if (Array.isArray(code)) {
      for (const part of code) follow(part, cls, depth);
      return;
    }
    const node = code as Expr;
    if (node.k === "class") {
      const page = classes.resolve(node.type, cls);
      if (page && classes.isPageClass(page) && !page.decl.isAbstract) found.add(page.decl.name);
      return;
    }
    if (node.k === "switch") {
      // The value the listener was made with picks the branch.
      const branch = node.cases.find((entry) => entry.labels?.some((label) => captured.has(lastName(label))));
      if (branch) return follow(branch.body, cls, depth);
    }
    if (node.k === "call" && node.name === "openPage") {
      const page = node.args[0] && sources.pageOf(lastName(node.args[0]));
      if (page) found.add(page);
    }
    if (node.k === "call" || node.k === "ref") {
      const owner = typeOf(classes, node.target, cls);
      for (const holder of owner ? classes.lineage(owner).chain : []) {
        for (const method of holder.decl.methods) {
          if (method.name !== node.name || !method.body || seen.has(method)) continue;
          seen.add(method);
          follow(method.body, owner!, depth + 1);
        }
      }
    }
    for (const part of Object.values(node)) follow(part, cls, depth);
  };
  if (listener instanceof Lambda)
    follow(
      listener.method === null ? listener.body : { k: "ref", target: listener.body, name: listener.method },
      listener.scope.self?.cls ?? listener.scope.cls,
      0,
    );
  else for (const method of listener.cls.decl.methods) follow(method.body, listener.cls, 0);
  return [...found];
}

/** The class of what a method is called on, as far as its declaration tells. */
function typeOf(classes: JavaClasses, target: Expr | null, cls: ClassInfo): ClassInfo | null {
  if (target === null || target.k === "this" || target.k === "super") return cls;
  if (target.k === "name" || (target.k === "field" && target.target.k === "this")) {
    for (let scope: ClassInfo | null = cls; scope; scope = scope.outer) {
      for (const owner of classes.lineage(scope).chain) {
        const field = owner.decl.fields.find((entry) => entry.name === target.name);
        if (field) return classes.resolve(field.type, owner);
      }
    }
  }
  return null;
}
