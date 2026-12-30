// The operators of Java, for values that may be unknown.

import { Obj, shownInText, Unknown, type Value } from "./values.ts";

/** Constants that stand for the device the pages are drawn for. */
export const PHONE_NAME = /^(SMART)?PHONE$/;

export function isNull(value: Value): Value {
  return value instanceof Unknown ? false : value === null || value === undefined;
}

export function negate(value: Value): Value {
  return typeof value === "boolean" ? !value : value;
}

const NUMBER_OPERATORS: Record<string, (left: number, right: number) => Value> = {
  "+": (left, right) => left + right,
  "-": (left, right) => left - right,
  "*": (left, right) => left * right,
  "/": (left, right) => (right === 0 ? 0 : Number.isInteger(left) && Number.isInteger(right) ? Math.trunc(left / right) : left / right),
  "%": (left, right) => (right === 0 ? 0 : left % right),
  "|": (left, right) => left | right,
  "&": (left, right) => left & right,
  "^": (left, right) => left ^ right,
  "<<": (left, right) => left << right,
  ">>": (left, right) => left >> right,
  ">>>": (left, right) => left >>> right,
  "<": (left, right) => left < right,
  ">": (left, right) => left > right,
  "<=": (left, right) => left <= right,
  ">=": (left, right) => left >= right,
};

function isSame(left: Value, right: Value): Value {
  if (left === null || right === null) return isNull(left === null ? right : left);
  if (!(left instanceof Unknown || right instanceof Unknown)) return left === right;
  const asksForPhone = [left, right].some((side) => side instanceof Obj && PHONE_NAME.test(side.constant ?? ""));
  return asksForPhone ? true : new Unknown("");
}

export function operate(op: string, left: Value, right: Value): Value {
  if (op === "==") return isSame(left, right);
  if (op === "!=") return negate(isSame(left, right));
  if (op === "+" && (typeof left === "string" || typeof right === "string")) return shownInText(left) + shownInText(right);
  if (typeof left === "number" && typeof right === "number") return NUMBER_OPERATORS[op]?.(left, right) ?? new Unknown("");
  // An unknown factor or summand leaves the known number as the best guess.
  if (["+", "-", "*", "/"].includes(op)) return typeof left === "number" ? left : typeof right === "number" ? right : left;
  if (op === "|") return typeof left === "number" ? left : right;
  return new Unknown("");
}
