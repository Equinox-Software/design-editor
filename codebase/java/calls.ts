// What methods of the Java and SWT library do that page code calls.

import type { Expr, FieldDecl, Stmt } from "./parser.ts";
import {
  type Builder,
  type Factory,
  type GridData,
  type GridLayout,
  isTagged,
  Lambda,
  Obj,
  type PageAction,
  PHONE_NAME,
  readable,
  Unknown,
  UNKNOWN_PICTURE,
  type Value,
  widgetOf,
} from "./widgets.ts";

// ------------------------------------------------------------ helpers

export const lastName = (expr: Expr): string => (expr.k === "name" || expr.k === "field" ? expr.name : "");

export function configureAction(action: PageAction, name: string, args: Value[]): Value {
  const [value] = args;
  switch (name) {
    case "setTitle":
      action.title = shown(value);
      return action;
    case "setImage":
      action.picture = isTagged(value, "picture") ? value : UNKNOWN_PICTURE;
      return action;
    case "setVisible":
    case "setEnabled":
      if (typeof value === "boolean") action[name === "setVisible" ? "visible" : "enabled"] = value;
      return action;
    case "setPlacementPriority":
      action.isInMenu = value instanceof Unknown && value.label === "LOW";
      return action;
    case "getId":
      return action.id;
    default:
      return new Unknown(name);
  }
}

export function initial(field: FieldDecl): Value {
  if (field.type === "boolean") return false;
  return /^(int|long|short|byte|float|double)$/.test(field.type) ? 0 : null;
}

export function nameWidget(value: Value, name: string): void {
  const widget = widgetOf(value);
  if (widget && !widget.name && widget.parent) widget.name = name;
}

/** Whether a branch only leaves the method, the loop or the program. */
export function leaves(body: Stmt[]): boolean {
  const last = body.at(-1);
  if (last?.k === "block") return leaves(last.body);
  return last !== undefined && ["return", "throw", "break", "continue"].includes(last.k) && (body.length === 1 || last.k === "throw");
}

export function fits(type: string, value: Value): number {
  if (typeof value === "string") return type === "String" ? 2 : /^(int|boolean|long)$/.test(type) ? -1 : 0;
  if (typeof value === "boolean") return type.toLowerCase() === "boolean" ? 2 : type === "int" || type === "String" ? -1 : 0;
  if (typeof value === "number") return /^(int|long|Integer|float|double|BigDecimal)$/.test(type) ? 2 : type === "String" || type === "boolean" ? -1 : 0;
  if (value instanceof Lambda) return /^(int|boolean|long|float|double|String|Integer|Color|Point)$/.test(type) ? -1 : 1;
  if (value instanceof Obj) return value.cls.decl.name === type.slice(type.lastIndexOf(".") + 1) ? 2 : 0;
  return 0;
}

export function shown(value: Value): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Unknown) return readable(value.label);
  if (value instanceof Obj) return value.constant ?? readable(value.cls.decl.name);
  if (isTagged(value, "builder")) return value.text;
  return typeof value === "object" ? "" : String(value);
}

export function isNull(value: Value): Value {
  return value instanceof Unknown ? false : value === null || value === undefined;
}

export function negate(value: Value): Value {
  return typeof value === "boolean" ? !value : value;
}

export function operate(op: string, left: Value, right: Value): Value {
  if (op === "==" || op === "!=") {
    const phone = [left, right].some((side) => side instanceof Obj && PHONE_NAME.test(side.constant ?? ""));
    let same: Value;
    if (left === null || right === null) same = isNull(left === null ? right : left);
    else if (left instanceof Unknown || right instanceof Unknown) same = phone ? true : new Unknown("");
    else same = left === right;
    return op === "==" ? same : negate(same);
  }
  if (op === "+" && (typeof left === "string" || typeof right === "string")) {
    const part = (side: Value): string => (side instanceof Unknown ? "…" : shown(side));
    return part(left) + part(right);
  }
  // An unknown factor or summand leaves the known number as the best guess.
  if (typeof left !== "number" || typeof right !== "number") {
    if (["+", "-", "*", "/"].includes(op)) return typeof left === "number" ? left : typeof right === "number" ? right : left;
    if (op === "|") return typeof left === "number" ? left : right;
    return new Unknown("");
  }
  switch (op) {
    case "+":
      return left + right;
    case "-":
      return left - right;
    case "*":
      return left * right;
    case "/":
      return right === 0 ? 0 : Number.isInteger(left) && Number.isInteger(right) ? Math.trunc(left / right) : left / right;
    case "%":
      return right === 0 ? 0 : left % right;
    case "|":
      return left | right;
    case "&":
      return left & right;
    case "^":
      return left ^ right;
    case "<<":
      return left << right;
    case ">>":
      return left >> right;
    case ">>>":
      return left >>> right;
    case "<":
      return left < right;
    case ">":
      return left > right;
    case "<=":
      return left <= right;
    case ">=":
      return left >= right;
    default:
      return new Unknown("");
  }
}

export function formatText(args: Value[]): Value {
  const [pattern, ...rest] = typeof args[0] === "string" ? args : args.slice(1);
  if (typeof pattern !== "string") return pattern instanceof Unknown ? pattern : new Unknown("");
  const text = (value: Value): string => (value instanceof Unknown || value === undefined ? "…" : shown(value));
  let next = 0;
  return pattern
    .replace(/\{(\d+)[^}]*\}/g, (_all, index: string) => text(rest[Number(index)]))
    .replace(/%(?:\d+\$)?[-+0-9.,]*([a-zA-Z%])/g, (_all, kind: string) => (kind === "%" ? "%" : kind === "n" ? "\n" : text(rest[next++])))
    .replace(/''/g, "'");
}

export function stringUtils(name: string, args: Value[]): Value {
  const [first, second] = args;
  if (first instanceof Unknown) return /^(is|equals|contains)/.test(name) ? new Unknown("") : first;
  const text = first === null || first === undefined ? "" : shown(first);
  switch (name) {
    case "isEmpty":
      return text === "";
    case "isBlank":
      return text.trim() === "";
    case "isNotEmpty":
      return text !== "";
    case "isNotBlank":
      return text.trim() !== "";
    case "equals":
      return second instanceof Unknown ? second : text === shown(second);
    case "defaultString":
    case "trimToEmpty":
    case "trim":
      return text;
    case "defaultIfBlank":
    case "defaultIfEmpty":
      return text || second;
    case "capitalize":
      return text.charAt(0).toUpperCase() + text.slice(1);
    default:
      return new Unknown(name);
  }
}

export function stringCall(text: string, name: string, args: Value[]): Value {
  const [first] = args;
  switch (name) {
    case "concat":
    case "append":
      return text + (first instanceof Unknown ? "…" : shown(first));
    case "isEmpty":
      return text === "";
    case "isBlank":
      return text.trim() === "";
    case "length":
      return text.length;
    case "equals":
      return first instanceof Unknown ? new Unknown("") : text === first;
    case "trim":
      return text.trim();
    case "toUpperCase":
      return text.toUpperCase();
    case "toLowerCase":
      return text.toLowerCase();
    case "replace":
      return typeof first === "string" ? text.replaceAll(first, shown(args[1])) : text;
    case "contains":
      return typeof first === "string" ? text.includes(first) : new Unknown("");
    case "startsWith":
      return typeof first === "string" ? text.startsWith(first) : new Unknown("");
    case "formatted":
      return formatText([text, ...args]);
    default:
      return /^(toString|intern|strip)$/.test(name) ? text : new Unknown(name);
  }
}

export function builderCall(builder: Builder, name: string, args: Value[]): Value {
  if (name === "append" || name === "add") {
    builder.text += args[0] instanceof Unknown ? "…" : shown(args[0]);
    return builder;
  }
  if (name === "insert") {
    builder.text = shown(args[1]) + builder.text;
    return builder;
  }
  if (name === "setLength" || name === "delete") {
    builder.text = "";
    return builder;
  }
  return stringCall(builder.text, name, args);
}

export function numberCall(value: number, name: string, args: Value[]): Value {
  if (/^(intValue|longValue|doubleValue|floatValue|stripTrailingZeros|setScale)$/.test(name)) return value;
  if (/^to(Plain)?String$/.test(name)) return String(value);
  const ops: Record<string, string> = { add: "+", subtract: "-", multiply: "*", divide: "/", equals: "==" };
  if (ops[name]) return operate(ops[name], value, args[0]);
  if (name === "compareTo" && typeof args[0] === "number") return Math.sign(value - args[0]);
  return new Unknown(name);
}

export const GRID_DATA_FIELDS: Record<string, keyof GridData> = {
  horizontalAlignment: "hAlign",
  verticalAlignment: "vAlign",
  grabExcessHorizontalSpace: "hGrab",
  grabExcessVerticalSpace: "vGrab",
  horizontalSpan: "hSpan",
  verticalSpan: "vSpan",
  widthHint: "width",
  heightHint: "height",
  minimumWidth: "width",
  minimumHeight: "height",
  horizontalIndent: "indent",
  verticalIndent: "vIndent",
  exclude: "exclude",
};

export function setGridData(data: GridData, name: string, value: Value): void {
  const field = GRID_DATA_FIELDS[name];
  if (field && typeof value === typeof data[field]) Object.assign(data, { [field]: value });
}

export function setLayout(layout: GridLayout, name: string, value: Value): void {
  if (name === "topControl") layout.topControl = value;
  else if (name === "makeColumnsEqualWidth") layout.equal = value === true;
  if (typeof value !== "number") return;
  if (name === "numColumns") layout.columns = value;
  else if (name === "marginWidth") Object.assign(layout, { left: value, right: value });
  else if (name === "marginHeight") Object.assign(layout, { top: value, bottom: value });
  else if (name === "marginLeft") layout.left += value;
  else if (name === "marginRight") layout.right += value;
  else if (name === "marginTop") layout.top += value;
  else if (name === "marginBottom") layout.bottom += value;
  else if (name === "horizontalSpacing") layout.hGap = value;
  else if (name === "verticalSpacing") layout.vGap = value;
  else if (name === "spacing") Object.assign(layout, { hGap: value, vGap: value });
}

export function factoryCall(factory: Factory, name: string, args: Value[]): Value {
  const { of } = factory;
  const [a, b, c, d] = args;
  const number = (value: Value, otherwise: number): number => (typeof value === "number" ? value : otherwise);
  if (name === "applyTo") {
    const widget = widgetOf(a);
    if (widget && of.t === "gridData") widget.gridData = { ...of };
    else if (widget && of.t === "layout") widget.layout = { ...of };
    return undefined;
  }
  if (name === "create") return { ...of };
  if (name === "copy") return { t: "factory", of: { ...of } };
  if (of.t === "gridData") {
    if (name === "grab") Object.assign(of, { hGrab: a !== false, vGrab: b !== false });
    else if (name === "align") Object.assign(of, { hAlign: number(a, of.hAlign), vAlign: number(b, of.vAlign) });
    else if (name === "span") Object.assign(of, { hSpan: number(a, 1), vSpan: number(b, 1) });
    else if (name === "hint") Object.assign(of, { width: number(a, -1), height: number(b, -1) });
    else if (name === "minSize") Object.assign(of, { width: Math.max(of.width, number(a, -1)), height: Math.max(of.height, number(b, -1)) });
    else if (name === "indent") Object.assign(of, { indent: number(a, 0), vIndent: number(b, 0) });
    else if (name === "exclude") of.exclude = a === true;
  } else if (name === "numColumns") of.columns = Math.max(1, number(a, 1));
  else if (name === "equalWidth") of.equal = a === true;
  else if (name === "margins") Object.assign(of, { left: number(a, 0), right: number(a, 0), top: number(b, 0), bottom: number(b, 0) });
  else if (name === "extendedMargins")
    Object.assign(of, { left: of.left + number(a, 0), right: of.right + number(b, 0), top: of.top + number(c, 0), bottom: of.bottom + number(d, 0) });
  else if (name === "spacing") Object.assign(of, { hGap: number(a, of.hGap), vGap: number(b, of.vGap) });
  return factory;
}
