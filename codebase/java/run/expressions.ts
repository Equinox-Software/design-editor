// Works out what expressions stand for, and stores what is assigned.

import type { Expr } from "../parse/syntax.ts";
import { SWT } from "../swt.ts";
import { gridDataField, setGridData, setLayout } from "./grid-calls.ts";
import type { Machine } from "./machine.ts";
import { callExpression } from "./method-calls.ts";
import { create } from "./objects.ts";
import { operate } from "./operators.ts";
import { runSwitch, truthOf } from "./statements.ts";
import { bundleOf, staticsOf, staticValue } from "./statics.ts";
import { Bundle, type ClassInfo, ClassRef, isTagged, Lambda, nameWidget, Obj, type Scope, Unknown, type Value } from "./values.ts";

type Of<Kind extends Expr["k"]> = Extract<Expr, { k: Kind }>;

export function evaluate(machine: Machine, expr: Expr, scope: Scope): Value {
  machine.page.step();
  switch (expr.k) {
    case "lit":
      return expr.value;
    case "this":
    case "super":
      return scope.self;
    case "name":
      return lookup(machine, expr.name, scope);
    case "field":
      return readField(machine, machine.eval(expr.target, scope), expr.name);
    case "call":
      return callExpression(machine, expr, scope);
    case "new":
      return create(machine, expr, scope);
    case "array":
      return expr.items.map((item) => machine.eval(item, scope));
    case "index": {
      const list = machine.eval(expr.target, scope);
      const index = machine.eval(expr.index, scope);
      return Array.isArray(list) && typeof index === "number" ? list[index] : new Unknown(list instanceof Unknown ? list.label : "");
    }
    case "assign":
      return assign(machine, expr, scope);
    case "binary":
      return binary(machine, expr, scope);
    case "unary":
      return unary(machine, expr, scope);
    case "cond": {
      const isEmpty = expr.yes.k === "lit" && (expr.yes.value === null || expr.yes.value === "");
      return machine.eval((truthOf(machine, expr.test, scope) ?? !isEmpty) ? expr.yes : expr.no, scope);
    }
    case "lambda":
      return new Lambda(expr.params, expr.body, scope);
    case "ref":
      return new Lambda([], expr.target, scope, expr.name);
    case "class":
      return new ClassRef(expr.type, machine.classes.resolve(expr.type, scope.cls));
    case "instanceof":
      return isInstance(machine, machine.eval(expr.value, scope), expr.type);
    case "switch": {
      const signal = runSwitch(machine, expr, scope);
      return signal?.k === "return" ? signal.value : new Unknown("");
    }
  }
}

/** The object around some code that has a field, from the inside out. */
function fieldOwner(scope: Scope, name: string): Obj | null {
  for (let at: Scope | null = scope; at; at = at.parent) if (at.self?.fields.has(name)) return at.self;
  return null;
}

function lookup(machine: Machine, name: string, scope: Scope): Value {
  const owner = scope.owner(name);
  if (owner) return owner.names.get(name);
  const object = fieldOwner(scope, name);
  if (object) return object.fields.get(name);
  for (let cls: ClassInfo | null = scope.cls; cls; cls = cls.outer) {
    const value = staticValue(machine, cls, name);
    if (value !== undefined) return value;
  }
  return /^[A-Z]/.test(name) ? classOrConstant(machine, name, scope.cls) : new Unknown(name);
}

/** What a capitalized name means outside its class: another class, or a constant that a static import names. */
function classOrConstant(machine: Machine, name: string, from: ClassInfo): Value {
  const { classes } = machine;
  const cls = classes.resolve(name, from);
  if (cls) return new ClassRef(name, cls);
  const imported = from.file.imports.get(name);
  const holder = imported && /^[A-Z][A-Z0-9_]+$/.test(name) ? classes.byName(imported.slice(0, imported.lastIndexOf("."))) : null;
  const value = holder ? staticValue(machine, holder, name) : undefined;
  return value === undefined ? new ClassRef(name, null) : value;
}

function readField(machine: Machine, target: Value, name: string): Value {
  if (target instanceof ClassRef) return target.info ? classMember(machine, target.info, name) : libraryConstant(target.name, name);
  if (target instanceof Bundle) return target.texts[name] ?? new Unknown(name);
  if (target instanceof Obj) return target.fields.has(name) ? target.fields.get(name) : new Unknown(name);
  if (Array.isArray(target)) return target.length;
  if (isTagged(target, "area")) return name === "x" || name === "width" ? target.w : target.h;
  if (isTagged(target, "gridData")) return gridDataField(target, name);
  return new Unknown(name);
}

function classMember(machine: Machine, cls: ClassInfo, name: string): Value {
  const nested = machine.classes.nested(cls, name);
  if (nested) return new ClassRef(name, nested);
  const value = staticValue(machine, cls, name) ?? new Unknown(name);
  return value instanceof Unknown ? (bundleOf(machine, cls)?.texts[name] ?? value) : value;
}

function libraryConstant(type: string, name: string): Value {
  if (type === "SWT") return SWT[name] ?? new Unknown(name);
  if (/^String(Utils)?$/.test(type)) return name === "SPACE" ? " " : "";
  if (/^(NumberUtils|Integer|BigDecimal|BigInteger|Long)$/.test(type)) return name.includes("ZERO") ? 0 : name.includes("ONE") ? 1 : new Unknown(name);
  if (type === "Boolean") return name === "TRUE";
  return /^[A-Z][a-z]/.test(name) ? new ClassRef(name, null) : new Unknown(name);
}

function isInstance({ classes }: Machine, value: Value, type: string): Value {
  if (value === null) return false;
  if (!(value instanceof Obj)) return new Unknown("");
  const { chain, base } = classes.lineage(value.cls);
  const isKnown = base === type || chain.some(({ decl }) => decl.name === type || decl.interfaces.includes(type));
  return isKnown ? true : new Unknown("");
}

function unary(machine: Machine, expr: Of<"unary">, scope: Scope): Value {
  const value = machine.eval(expr.value, scope);
  if (expr.op === "!") return typeof value === "boolean" ? !value : new Unknown("");
  if (typeof value !== "number" || expr.op === "+") return value;
  if (expr.op === "-") return -value;
  if (expr.op === "~") return ~value;
  const next = value + (expr.op === "++" ? 1 : -1);
  store(machine, expr.value, next, scope);
  return expr.postfix ? value : next;
}

function binary(machine: Machine, expr: Of<"binary">, scope: Scope): Value {
  const left = machine.eval(expr.left, scope);
  if (expr.op !== "&&" && expr.op !== "||") return operate(expr.op, left, machine.eval(expr.right, scope));
  const decides = expr.op === "||";
  if (left === decides) return decides;
  const right = machine.eval(expr.right, scope);
  if (right === decides) return decides;
  return typeof left === "boolean" && typeof right === "boolean" ? right : new Unknown("");
}

function assign(machine: Machine, expr: Of<"assign">, scope: Scope): Value {
  const given = machine.eval(expr.value, scope);
  const value = expr.op === "=" ? given : operate(expr.op.slice(0, -1), machine.eval(expr.target, scope), given);
  store(machine, expr.target, value, scope);
  return value;
}

function store(machine: Machine, target: Expr, value: Value, scope: Scope): void {
  if (target.k === "name") storeName(machine, target.name, value, scope);
  else if (target.k === "field") storeField(machine, machine.eval(target.target, scope), target.name, value);
  else if (target.k === "index") {
    const list = machine.eval(target.target, scope);
    const index = machine.eval(target.index, scope);
    if (Array.isArray(list) && typeof index === "number" && index < 1000) list[index] = value;
  }
}

function storeName(machine: Machine, name: string, value: Value, scope: Scope): void {
  nameWidget(value, name);
  const owner = scope.owner(name)?.names ?? fieldOwner(scope, name)?.fields;
  if (owner) {
    owner.set(name, value);
    return;
  }
  for (const cls of machine.classes.lineage(scope.cls).chain) {
    const values = staticsOf(machine, cls);
    if (values.has(name)) values.set(name, value);
  }
}

function storeField(machine: Machine, object: Value, name: string, value: Value): void {
  nameWidget(value, name);
  if (object instanceof Obj) object.fields.set(name, value);
  else if (isTagged(object, "gridData")) setGridData(object, name, value);
  else if (isTagged(object, "layout")) setLayout(object, name, value);
  else if (object instanceof ClassRef && object.info) staticsOf(machine, object.info).set(name, value);
}
