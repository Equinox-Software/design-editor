// What the methods of texts, text builders and numbers do.

import { operate } from "./operators.ts";
import { type Builder, shown, shownInText, Unknown, type Value } from "./values.ts";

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
      return text + shownInText(first);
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
    builder.text += shownInText(args[0]);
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
