// Reads and checks the arguments of a tool call.

import type { JsonFormsElement } from "../src/core/model.ts";
import { parseDataSchema, parseUiSchema } from "../src/exchange/jsonforms/bundle.ts";

/** MCP arguments may arrive as parsed JSON or as a JSON string. */
function jsonArg(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (typeof value === "string") return JSON.parse(value);
  return value;
}

export function uiSchemaArg(value: unknown): JsonFormsElement {
  const parsed = jsonArg(value);
  return parseUiSchema(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
}

export function dataSchemaArg(value: unknown): unknown {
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
