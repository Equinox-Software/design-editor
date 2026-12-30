// Runs method calls: those of the page's own classes, and what is known of the
// methods outside the sources.

import type { Expr, MethodDecl } from "../parse/syntax.ts";
import { SYSTEM_COLORS } from "../swt.ts";
import { factoryCall } from "./grid-calls.ts";
import { listCall, staticCall, UNWRAPS } from "./library.ts";
import type { Machine } from "./machine.ts";
import { bindParameters, singleton } from "./objects.ts";
import { operate } from "./operators.ts";
import { IMAGE_MAKER, pictureFrom } from "./pictures.ts";
import { bundleOf, staticsOf } from "./statics.ts";
import { builderCall, numberCall, stringCall } from "./text-calls.ts";
import { ACTION_CALL, configureAction } from "./title-bar.ts";
import { Bundle, type ClassInfo, ClassRef, isTagged, Lambda, Obj, readable, Scope, shown, Unknown, type Value, widgetOf } from "./values.ts";
import { widgetCall } from "./widget-calls.ts";

type Call = Extract<Expr, { k: "call" }>;

/** Questions about the device; the pages are drawn as an Android phone shows them. */
const IS_ANDROID = /^is\w*Android/i;
const IS_APPLE = /^is\w*(Apple|IOS|IPhone|IPad|HomeIndicator)/i;
const SIZE_GETTER = /^(getSize|getBounds|getClientArea|computeSize)$/;

export function callExpression(machine: Machine, expr: Call, scope: Scope): Value {
  const { name } = expr;
  const args = argumentsOf(machine, expr, scope);
  if (/^configureBackNavigation/.test(name) && args.some((arg) => arg instanceof Obj && /^NO_/.test(arg.constant ?? ""))) machine.page.canGoBack = false;
  if (expr.target === null) return callUnqualified(machine, name, args, scope);
  if (expr.target.k === "super" && scope.self) {
    const parent = machine.classes.parentOf(scope.cls);
    const run = parent && declaredMethod(machine, parent, name, args);
    return run ? run(scope.self) : callUndeclared(machine, scope.self, name, args);
  }
  if (IS_ANDROID.test(name)) return true;
  if (IS_APPLE.test(name)) return false;
  const target = machine.eval(expr.target, scope);
  const value = callMethod(machine, target, name, args);
  return value instanceof Unknown ? (pictureFrom(machine, name, args, target, scope.cls) ?? value) : value;
}

function argumentsOf(machine: Machine, { name, args }: Call, scope: Scope): Value[] {
  const values = args.map((arg) => machine.eval(arg, scope));
  // What depends on data starts out unselected and closed.
  return /^set(Selected|Expanded|Checked)$/.test(name) ? values.map((value) => (value instanceof Unknown ? false : value)) : values;
}

/** A method a class or its parents declare, ready to run on an object; null when there is none. */
function declaredMethod(machine: Machine, cls: ClassInfo, name: string, args: Value[]): ((self: Obj | null) => Value) | null {
  const found = machine.classes.findMethod(cls, name, args.length);
  return found && ((self) => invoke(machine, found.cls, machine.classes.overload(found, args), self, args));
}

function invoke(machine: Machine, cls: ClassInfo, method: MethodDecl, self: Obj | null, args: Value[]): Value {
  const { page } = machine;
  return page.nested(
    () => {
      const scope = new Scope(self, cls, self?.scope ?? null);
      bindParameters(scope, method, args);
      const before = page.loaded.count;
      const signal = machine.run(method.body ?? [], scope);
      const value = signal?.k === "return" ? signal.value : undefined;
      // A picture painted over a file still looks most like that file.
      return value instanceof Unknown && page.loaded.count > before && IMAGE_MAKER.test(method.name) ? page.loaded.picture : value;
    },
    () => new Unknown(method.name),
  );
}

/** A call without a target: of the object, of the objects around it, or of the classes around them. */
function callUnqualified(machine: Machine, name: string, args: Value[], scope: Scope): Value {
  for (let at: Scope | null = scope; at; at = at.parent) {
    const run = declaredMethod(machine, at.self?.cls ?? at.cls, name, args);
    if (run) return run(at.self);
  }
  for (let { outer } = scope.cls; outer; outer = outer.outer) {
    const run = declaredMethod(machine, outer, name, args);
    if (run) return run(null);
  }
  if (ACTION_CALL.test(name)) return machine.page.titleBar.call(name, args);
  return scope.self ? callUndeclared(machine, scope.self, name, args) : new Unknown(name);
}

export function callMethod(machine: Machine, target: Value, name: string, args: Value[]): Value {
  const bound = bindText(target, name, args);
  if (bound) return bound;
  const run = target instanceof Obj ? declaredMethod(machine, target.cls, name, args) : null;
  if (ACTION_CALL.test(name) && !run) return machine.page.titleBar.call(name, args);
  if (target instanceof Obj) return run ? run(target) : callUndeclared(machine, target, name, args);
  if (target instanceof ClassRef) return callStatic(machine, target, name, args);
  if (target instanceof Bundle) return typeof args[0] === "string" ? (target.texts[args[0]] ?? new Unknown(args[0])) : new Unknown(name);
  if (target instanceof Lambda) return callLambda(machine, target, args);
  if (target instanceof Unknown) return callUnknown(machine, target, name, args);
  if (Array.isArray(target)) return listCall(target, name, args, (code, values) => callLambda(machine, code, values));
  if (typeof target === "string") return stringCall(target, name, args);
  if (typeof target === "number") return numberCall(target, name, args);
  if (isTagged(target, "action")) return configureAction(target, name, args);
  if (isTagged(target, "widget")) return widgetCall(target.widget, target, name, args, machine.host);
  if (isTagged(target, "factory")) return factoryCall(target, name, args);
  if (isTagged(target, "font")) return target;
  if (isTagged(target, "builder")) return builderCall(target, name, args);
  if (isTagged(target, "member")) return (args[0] instanceof Bundle ? args[0].texts[target.name] : undefined) ?? new Unknown(target.name);
  return new Unknown(name);
}

/** A method no source declares: of the page, of the widget, or of an enum constant. */
function callUndeclared(machine: Machine, object: Obj, name: string, args: Value[]): Value {
  if (object.constant !== null) {
    if (name === "name" || name === "toString") return object.constant;
    if (name === "ordinal") return object.cls.decl.constants.findIndex((entry) => entry.name === object.constant);
  }
  if (name === "equals") return operate("==", object, args[0]);
  if (object.widget) return widgetCall(object.widget, object, name, args, machine.host);
  if (name === "setTitle" && !(args[0] instanceof Unknown)) machine.page.title = shown(args[0]);
  return new Unknown(name);
}

/** Calls on objects only the run time knows, which mostly give another one of those. */
function callUnknown(machine: Machine, target: Unknown, name: string, args: Value[]): Value {
  const [first] = args;
  if (name === "getSystemColor" && typeof first === "number") return { t: "color", hex: SYSTEM_COLORS[first] ?? "#000000" };
  if (name === "changeFont") return changedFont(args);
  if (/^(forEach|ifPresent)$/.test(name)) callLambda(machine, first, [new Unknown(target.label)]);
  if (SIZE_GETTER.test(name)) return { t: "area", ...machine.screen };
  if (UNWRAPS.test(name)) return target;
  if (name === "format" && target.label === "DecimalFormat" && typeof first === "number")
    return first.toLocaleString(machine.sources.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return new Unknown(name);
}

const changedFont = (args: Value[]): Value => ({ t: "font", size: Number(args[1]) || 14, style: Number(args[2]) || 0 });

function callStatic(machine: Machine, target: ClassRef, name: string, args: Value[]): Value {
  const { info } = target;
  if (name === "changeFont") return changedFont(args);
  if (/^get(Simple|Canonical)?Name$/.test(name) && args.length === 0) return target.name;
  if (!info) {
    if (name.endsWith("Instance")) return singleton(machine, args[0]) ?? new Unknown(target.name);
    return staticCall(target.name, name, args, (bundle) => machine.sources.messages(bundle));
  }
  const bundle = name === "get" ? bundleOf(machine, info) : null;
  if (bundle) return bundle;
  if (info.decl.kind === "enum" && name === "values")
    return [...staticsOf(machine, info).values()].filter((value) => value instanceof Obj && value.constant !== null);
  if (/^get(Declared)?Field$/.test(name) && typeof args[0] === "string") return { t: "member", name: args[0] };
  const run = declaredMethod(machine, info, name, args);
  const result = run ? run(null) : new Unknown(name);
  return result instanceof Unknown && name.endsWith("Instance") ? (singleton(machine, args[0]) ?? result) : result;
}

/** Runs the code a listener or a function stands for. */
export function callLambda(machine: Machine, code: Value, args: Value[]): Value {
  if (code instanceof Obj) {
    const method = code.cls.decl.methods.find((entry) => entry.body && entry.params.length === args.length);
    return method ? invoke(machine, code.cls, method, code, args) : new Unknown("");
  }
  if (!(code instanceof Lambda)) return new Unknown("");
  const scope = new Scope(code.scope.self, code.scope.cls, code.scope);
  if (code.method !== null) return callMethod(machine, machine.eval(code.body as Expr, scope), code.method, args);
  code.params.forEach((param, index) => scope.names.set(param, args[index]));
  if (!Array.isArray(code.body)) return machine.eval(code.body, scope);
  const signal = machine.run(code.body, scope);
  return signal?.k === "return" ? signal.value : undefined;
}

/** Data binding helpers: a widget and the value it will show. */
function bindText(target: Value, name: string, args: Value[]): Value {
  const label = target instanceof ClassRef ? target.name : "";
  if (!/(Listener|Binding|Binder)$/.test(label) || !/^(create|bind)/.test(name)) return null;
  const widget = args.map(widgetOf).find(Boolean);
  const value = args.find((arg) => arg instanceof Unknown);
  if (!widget || !(value instanceof Unknown)) return null;
  if (!widget.text && ["label", "text"].includes(widget.kind)) {
    widget.text = readable(value.label);
    widget.dynamic = true;
  }
  return new Unknown(label);
}
