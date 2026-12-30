// Finds the classes, superclasses and methods the code of a page refers to.

import type { ClassDecl, MethodDecl } from "../parse/syntax.ts";
import { type WidgetKind, WIDGETS } from "../widgets.ts";
import type { JavaSources } from "./sources.ts";
import { type ClassInfo, Lambda, Obj, type Value } from "./values.ts";

/** The last part of a qualified name. */
export const simpleName = (name: string): string => name.slice(name.lastIndexOf(".") + 1);

/** How well a value suits the type of a parameter; below zero not at all. */
function fits(type: string, value: Value): number {
  if (typeof value === "string") return type === "String" ? 2 : /^(int|boolean|long)$/.test(type) ? -1 : 0;
  if (typeof value === "boolean") return type.toLowerCase() === "boolean" ? 2 : type === "int" || type === "String" ? -1 : 0;
  if (typeof value === "number") return /^(int|long|Integer|float|double|BigDecimal)$/.test(type) ? 2 : type === "String" || type === "boolean" ? -1 : 0;
  if (value instanceof Lambda) return /^(int|boolean|long|float|double|String|Integer|Color|Point)$/.test(type) ? -1 : 1;
  if (value instanceof Obj) return value.cls.decl.name === simpleName(type) ? 2 : 0;
  return 0;
}

export class JavaClasses {
  private readonly known = new Map<string, ClassInfo | null>();
  private readonly nestedInfos = new Map<ClassDecl, ClassInfo>();
  private readonly parents = new Map<ClassInfo, ClassInfo | null>();

  constructor(private readonly sources: JavaSources) {}

  byName(name: string): ClassInfo | null {
    const known = this.known.get(name);
    if (known !== undefined) return known;
    this.known.set(name, null);
    const simple = simpleName(name);
    const file = this.sources.load(name);
    let info: ClassInfo | null = null;
    if (file) {
      const decl = file.classes.find((entry) => entry.name === simple);
      if (decl) info = { decl, file, outer: null, statics: null };
    } else if (name.includes(".")) {
      const outer = this.byName(name.slice(0, name.lastIndexOf(".")));
      if (outer) info = this.nested(outer, simple);
    }
    this.known.set(name, info);
    return info;
  }

  nested(outer: ClassInfo, name: string): ClassInfo | null {
    const decl = outer.decl.classes.find((entry) => entry.name === name);
    if (!decl) return null;
    let info = this.nestedInfos.get(decl);
    if (!info) this.nestedInfos.set(decl, (info = { decl, file: outer.file, outer, statics: null }));
    return info;
  }

  /** The class a name means in `from`; `start` is where the search for nested classes starts. */
  resolve(type: string, from: ClassInfo, start: ClassInfo | null = from): ClassInfo | null {
    const [first, ...rest] = type.split(".");
    let found: ClassInfo | null = null;
    for (let scope = start; scope && !found; scope = scope.outer) {
      if (scope.decl.name === first) found = scope;
      for (let cls: ClassInfo | null = scope, guard = 0; cls && !found && guard < 12; cls = this.parentOf(cls), guard += 1) found = this.nested(cls, first);
    }
    const { file } = from;
    found ??= file.imports.has(first) ? this.byName(file.imports.get(first)!) : this.byName(`${file.package}.${first}`);
    if (!found && !file.imports.has(first)) {
      for (const wildcard of file.wildcards) if ((found = this.byName(`${wildcard}.${first}`))) break;
    }
    if (!found && rest.length > 0) return this.byName(type);
    for (const part of rest) found = found && this.nested(found, part);
    return found;
  }

  parentOf(cls: ClassInfo): ClassInfo | null {
    let parent = this.parents.get(cls);
    if (parent === undefined) {
      this.parents.set(cls, null);
      parent = cls.decl.parent ? this.resolve(cls.decl.parent, cls, cls.outer) : null;
      this.parents.set(cls, parent);
    }
    return parent;
  }

  /** The class and its superclasses, as far as the sources go, and the first name beyond them. */
  lineage(cls: ClassInfo): { chain: ClassInfo[]; base: string | null } {
    const chain = [cls];
    for (;;) {
      const last = chain.at(-1)!;
      const parent = this.parentOf(last);
      if (!parent || chain.includes(parent)) return { chain, base: last.decl.parent };
      chain.push(parent);
    }
  }

  widgetKind(cls: ClassInfo): WidgetKind | null {
    const { base } = this.lineage(cls);
    return base ? (WIDGETS[simpleName(base)] ?? null) : null;
  }

  /** Whether a class is a page people can open. */
  isPage(name: string): boolean {
    const cls = this.byName(name);
    return cls !== null && cls.decl.kind === "class" && !cls.decl.isAbstract && this.isPageClass(cls);
  }

  isPageClass(cls: ClassInfo): boolean {
    return /^(AbstractPage|Page|Shell)$/.test(this.lineage(cls).base ?? "");
  }

  /** The method a call means, in the class, its superclasses or its interfaces. */
  findMethod(cls: ClassInfo, name: string, count: number): { method: MethodDecl; cls: ClassInfo } | null {
    let spare: { method: MethodDecl; cls: ClassInfo } | null = null;
    for (const owner of this.lineage(cls).chain) {
      for (const method of owner.decl.methods) {
        if (method.name !== name || !method.body) continue;
        if (method.params.length === count) return { method, cls: owner };
        if (method.params.at(-1)?.varargs && count >= method.params.length - 1) spare ??= { method, cls: owner };
      }
      for (const type of owner.decl.interfaces) {
        const face = this.resolve(type, owner);
        const method = face?.decl.methods.find((entry) => entry.name === name && entry.body && entry.params.length === count);
        if (face && method) spare ??= { method, cls: face };
      }
    }
    return spare;
  }

  /** The best of the methods that share the name of the found one. */
  overload(found: { method: MethodDecl; cls: ClassInfo }, args: Value[]): MethodDecl {
    const candidates = found.cls.decl.methods.filter((entry) => entry.name === found.method.name && entry.body);
    return candidates.length > 1 ? (this.pickOverload(candidates, args) ?? found.method) : found.method;
  }

  /** The method whose parameters suit the values best. */
  pickOverload(candidates: MethodDecl[], args: Value[]): MethodDecl | null {
    const score = (method: MethodDecl): number => {
      if (method.params.length !== args.length) return method.params.at(-1)?.varargs && args.length >= method.params.length - 1 ? 0 : -1;
      return 1 + method.params.reduce((sum, param, index) => sum + fits(param.type, args[index]), 0);
    };
    let best: MethodDecl | null = null;
    for (const method of candidates) if (score(method) >= 0 && (!best || score(method) > score(best))) best = method;
    return best;
  }
}
