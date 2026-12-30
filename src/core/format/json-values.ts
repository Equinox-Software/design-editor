// Property values that are written as JSON, in files and by agents alike. What is wrong
// with one goes to `refuse`, which knows where the value came from.

import type { ComponentProperty, TextRun } from "../design/model.ts";
import { isObject, isScalar, type Scalar } from "../../shared/json.ts";

type Refuse = (message: string) => never;

const isText = (value: unknown): value is string => typeof value === "string";

const PROPERTY_TYPES: readonly ComponentProperty["type"][] = ["text", "image", "color", "boolean", "size"];

export function readRun(entry: unknown, refuse: Refuse): TextRun {
  if (!isObject(entry) || !isText(entry.text)) return refuse("each run needs a text string");
  const { text, bold, color, link, fontFamily } = entry;
  return {
    text,
    ...(bold === true ? { bold } : {}),
    ...(isText(color) ? { color } : {}),
    ...(isText(link) ? { link } : {}),
    ...(isText(fontFamily) ? { fontFamily } : {}),
  };
}

export function readComponentProperty(entry: unknown, refuse: Refuse): ComponentProperty {
  if (!isObject(entry) || !isText(entry.name) || !entry.name) return refuse("a component property needs a name");
  const { name, type, part, field, default: preset, options, values } = entry;
  if (!(PROPERTY_TYPES as readonly string[]).includes(String(type))) return refuse(`unknown component property type "${String(type)}"`);
  if (options !== undefined && (!Array.isArray(options) || !options.every(isText))) return refuse("property options must be a list of strings");
  return {
    name,
    type: type as ComponentProperty["type"],
    ...(isText(part) ? { part } : {}),
    ...(isText(field) ? { field } : {}),
    ...(isScalar(preset) ? { default: preset } : {}),
    ...(options ? { options } : {}),
    ...(isObject(values) ? { values: values as Record<string, Scalar> } : {}),
  };
}
