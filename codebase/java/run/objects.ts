// Creates the objects of a page: those of its own classes with their
// constructors and fields, and the widgets and values of the libraries.

import type { Expr, FieldDecl, MethodDecl, Stmt } from "../parse/syntax.ts";
import { SWT } from "../swt.ts";
import { createWidget, WIDGETS } from "../widgets.ts";
import { simpleName } from "./classes.ts";
import { libraryObject } from "./library.ts";
import type { Machine } from "./machine.ts";
import { pictureFrom } from "./pictures.ts";
import { type ClassInfo, ClassRef, Obj, Scope, Unknown, type Value, widgetOf } from "./values.ts";

/** Classes whose objects carry data or behaviour, never widgets. */
const OPAQUE =
  /(BO|BOImpl|Model|Service|ServiceImpl|DTO|Dto|Handler|Controller|Strategy|Converter|Manager|PD|Action|Helper|Navigator|Dialog|Popup|Scanner|ScannerImpl|LoadingIndicator|Exception)$|^(To|Type)[A-Z]/;

/** Runs a "new" expression. */
export function create(machine: Machine, expr: Extract<Expr, { k: "new" }>, scope: Scope): Value {
  const args = expr.args.map((arg) => machine.eval(arg, scope));
  const named = machine.classes.resolve(expr.type, scope.cls);
  if (expr.body) {
    const cls: ClassInfo = { decl: expr.body, file: scope.cls.file, outer: scope.cls, statics: null };
    if (!named || named.decl.kind === "interface") return libraryWidget(expr.type, args) ?? new Obj(cls, null, scope);
    return instantiate(machine, cls, args, scope);
  }
  if (named) return instantiate(machine, named, args, named.outer ? scope : null);
  const type = simpleName(expr.type);
  return libraryWidget(type, args) ?? libraryObject(type, args) ?? pictureFrom(machine, type, args, null, scope.cls) ?? new Unknown(type);
}

function instantiate(machine: Machine, cls: ClassInfo, args: Value[], scope: Scope | null = null): Value {
  const { classes } = machine;
  const { name, kind } = cls.decl;
  if (kind === "interface" || classes.lineage(cls).base === "Shell" || (!classes.widgetKind(cls) && OPAQUE.test(name))) return new Unknown(name);
  const object = new Obj(cls, null, scope);
  construct(machine, object, cls, args);
  return object;
}

/** Holders of session-wide instances are given the class to create. */
export function singleton(machine: Machine, type: Value): Value {
  if (!(type instanceof ClassRef) || !type.info) return null;
  const { singletons } = machine;
  if (!singletons.has(type.info)) singletons.set(type.info, instantiate(machine, type.info, []));
  return singletons.get(type.info);
}

type ConstructorCall = Extract<Expr, { k: "call" }>;

/** The call of another constructor that a constructor starts with. */
function explicitCall(first: Stmt | undefined): ConstructorCall | null {
  if (first?.k !== "expr" || first.expr.k !== "call") return null;
  const { target, name } = first.expr;
  return target === null && (name === "this" || name === "super") ? first.expr : null;
}

/** Runs the constructor of a class on an object, after those of its superclasses. */
export function construct(machine: Machine, object: Obj, cls: ClassInfo, args: Value[]): void {
  const { classes } = machine;
  const chosen = classes.pickOverload(cls.decl.constructors, args);
  const scope = new Scope(object, cls, object.scope);
  if (chosen) bindParameters(scope, chosen, args);
  const body = chosen?.body ?? [];
  const explicit = explicitCall(body[0]);
  const valuesOf = (call: ConstructorCall): Value[] => call.args.map((arg) => machine.eval(arg, scope));

  if (explicit?.name === "this") {
    constructAgain(machine, object, cls, chosen, valuesOf(explicit));
    machine.run(body.slice(1), scope);
    return;
  }

  const fields = cls.decl.fields.filter((field) => !field.isStatic);
  // A parent's constructor may call methods that already set them.
  for (const field of fields) object.fields.set(field.name, initialValue(field));
  const parent = classes.parentOf(cls);
  const forParent = explicit ? valuesOf(explicit) : object.cls === cls && !chosen ? args : [];
  if (parent) construct(machine, object, parent, forParent);
  else if (cls.decl.parent) constructWidget(object, cls.decl.parent, forParent);
  for (const { name, init } of fields) {
    if (!init) continue;
    const value = machine.page.attempt(() => machine.eval(init, scope));
    object.fields.set(name, value);
  }
  machine.run(explicit ? body.slice(1) : body, scope);
}

/** Runs the constructor that another one of the same class calls. */
function constructAgain(machine: Machine, object: Obj, cls: ClassInfo, caller: MethodDecl | null, args: Value[]): void {
  const others = cls.decl.constructors.filter((entry) => entry !== caller);
  const target = machine.classes.pickOverload(others, args);
  if (!target) return;
  const constructors = [target, ...others.filter((entry) => entry !== target)];
  construct(machine, object, { ...cls, decl: { ...cls.decl, constructors } }, args);
}

function initialValue({ type }: FieldDecl): Value {
  if (type === "boolean") return false;
  return /^(int|long|short|byte|float|double)$/.test(type) ? 0 : null;
}

/** Gives an object whose class extends a widget of the libraries that widget. */
function constructWidget(object: Obj, base: string, args: Value[]): void {
  const kind = WIDGETS[simpleName(base)];
  if (!kind) return;
  const style = typeof args[1] === "number" ? args[1] : 0;
  object.widget = createWidget(kind, object.cls.decl.name, widgetOf(args[0]), style);
  object.widget.hasScrollbar = base.endsWith("ScrollingComposite") && (style & SWT.V_SCROLL) !== 0;
}

function libraryWidget(type: string, args: Value[]): Value {
  const kind = WIDGETS[type];
  const parent = widgetOf(args[0]);
  return kind && parent ? { t: "widget", widget: createWidget(kind, type, parent, typeof args[1] === "number" ? args[1] : 0) } : null;
}

export function bindParameters(scope: Scope, { params }: MethodDecl, args: Value[]): void {
  params.forEach((param, index) => {
    const isRest = param.varargs && !(args.length === params.length && Array.isArray(args[index]));
    scope.names.set(param.name, isRest ? args.slice(index) : args[index]);
  });
}
