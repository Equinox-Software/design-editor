// Reads and checks the arguments of a tool call.

import { type JsonFormsBundle, parseDataSchema, parseUiSchema, readJsonFormsBundle } from "../src/core/jsonforms/bundle.ts";
import type { Args, InputSchema } from "./tool.ts";

/** MCP arguments may arrive as parsed JSON or as a JSON string. */
function jsonArg(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (typeof value === "string") return JSON.parse(value);
  return value;
}

/** A ui schema and its data schema, or a whole bundle or module given as the ui schema. */
export function formArgs(uiSchema: unknown, dataSchema: unknown): JsonFormsBundle {
  const value = jsonArg(uiSchema);
  const isBundle = value !== null && typeof value === "object" && !("type" in value);
  const bundle = (isBundle && readJsonFormsBundle(value)) || { uiSchema: parseUiSchema(typeof value === "string" ? value : JSON.stringify(value)) };
  return { ...bundle, dataSchema: dataSchemaArg(dataSchema) ?? bundle.dataSchema };
}

function dataSchemaArg(value: unknown): unknown {
  const parsed = jsonArg(value);
  if (parsed === undefined) return undefined;
  return parseDataSchema(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
}

export function boolArg(value: unknown, fallback = false): boolean {
  if (value === undefined) return fallback;
  return value === true || value === "true" || value === 1 || value === "1";
}

export function numberArg(value: unknown, fallback: number | undefined): number | undefined {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export const optionalText = (value: unknown): string | undefined => (value === undefined ? undefined : String(value));
export const optionalNumber = (value: unknown): number | undefined => (value === undefined ? undefined : Number(value));

/** The check of the arguments sees to it that there is one; empty otherwise. */
export const requiredText = (value: unknown): string => String(value ?? "");

/** Tells an agent what is wrong with its arguments, instead of ignoring a name it made up. */
export function problemWith(args: Args, { properties, required = [] }: InputSchema): string | null {
  const names = Object.keys(properties);
  const unknown = Object.keys(args).filter((name) => !names.includes(name));
  if (unknown.length > 0) return `there is no argument ${unknown.map((name) => `"${name}"`).join(", ")}; this tool takes ${names.join(", ") || "none"}`;
  const missing = required.filter((name) => args[name] === undefined || args[name] === "");
  if (missing.length > 0) return `missing ${missing.map((name) => `"${name}"`).join(", ")}`;
  for (const [name, value] of Object.entries(args)) {
    const { enum: allowed } = (properties[name] ?? {}) as { enum?: unknown[] };
    if (allowed && value !== undefined && !allowed.includes(value)) return `"${name}" is ${JSON.stringify(value)}, but must be one of ${allowed.join(", ")}`;
  }
  return null;
}
