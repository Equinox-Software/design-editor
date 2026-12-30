// Applies the properties an agent passes to a layer.

import { DEVICES, type DesignNode } from "../design/model.ts";
import { isObject, type JsonObject } from "../../shared/json.ts";
import {
  numberValue,
  parseBorder,
  parseComponentProperties,
  parseIcon,
  parseImageCrop,
  parseImageFit,
  parseImageFocus,
  parseLink,
  parseNodeType,
  parseProps,
  parseRuns,
  parseScreen,
  parseShadow,
  parseSizing,
  parseStack,
  stringValue,
} from "./node-values.ts";

interface AppliedPatch {
  changed: string[];
  parentId?: string | null | undefined;
  hasParent?: boolean;
  index?: number | undefined;
  hasIndex?: boolean;
}

/** The value for the layer; null takes the property away and undefined leaves it as it is. */
type Read = (value: unknown, field: string) => unknown;

const atLeast =
  (least: number): Read =>
  (value, field) =>
    Math.max(least, numberValue(value, field));
const orNull =
  (read: Read): Read =>
  (value, field) =>
    value === null ? null : read(value, field);
const orEmpty =
  (read: Read): Read =>
  (value, field) =>
    value === null || value === "" ? null : read(value, field);
const copyOfObject: Read = (value) => (isObject(value) ? structuredClone(value) : value === null ? null : undefined);

function parseAlign(value: unknown): unknown {
  if (value !== "left" && value !== "center" && value !== "right") throw new Error('align must be "left", "center" or "right"');
  return value;
}

function parseLineHeight(value: unknown): number {
  const height = numberValue(value, "lineHeight");
  if (!(height > 0)) throw new Error("lineHeight must be positive");
  return height;
}

function parseClip(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("clip must be a boolean or null");
  return value;
}

const parseHideOn: Read = (value) => (Array.isArray(value) ? value.filter((entry) => DEVICES.includes(entry)) : value === null ? null : undefined);

type Target = keyof DesignNode | ((node: DesignNode) => keyof DesignNode);

const colorField = (node: DesignNode): keyof DesignNode => (node.type === "text" || node.type === "icon" ? "textColor" : "fill");

/** In the order they are applied: of two names for one property the later one wins, and the type decides what a color is for. */
const FIELDS: ReadonlyArray<[name: string, read: Read, target?: Target]> = [
  ["type", parseNodeType],
  ["name", stringValue],
  ["x", numberValue],
  ["y", numberValue],
  ["width", atLeast(1), "w"],
  ["height", atLeast(1), "h"],
  ["fill", stringValue],
  ["background", stringValue, "fill"],
  ["color", stringValue, colorField],
  ["radius", atLeast(0)],
  ["opacity", (value, field) => Math.max(0, Math.min(1, numberValue(value, field)))],
  ["visible", (value) => value !== false],
  ["text", stringValue],
  ["fontSize", atLeast(1)],
  ["fontWeight", (value, field) => Math.round(numberValue(value, field))],
  ["textColor", stringValue],
  ["align", parseAlign],
  ["fontFamily", orEmpty(stringValue)],
  ["lineHeight", orNull(parseLineHeight)],
  ["letterSpacing", orNull(numberValue)],
  ["runs", parseRuns],
  ["sizing", parseSizing],
  ["minW", orNull(atLeast(0))],
  ["maxW", orNull(atLeast(0))],
  ["minH", orNull(atLeast(0))],
  ["maxH", orNull(atLeast(0))],
  ["clip", orNull(parseClip)],
  ["border", parseBorder],
  ["shadow", parseShadow],
  ["component", orEmpty(stringValue)],
  ["stack", parseStack],
  ["link", parseLink],
  ["icon", parseIcon],
  ["image", orEmpty(stringValue)],
  ["imageFit", parseImageFit],
  ["imageFocus", parseImageFocus],
  ["imageCrop", parseImageCrop],
  ["properties", parseComponentProperties],
  ["props", parseProps],
  ["slot", orEmpty(stringValue)],
  ["screen", parseScreen],
  ["jsonforms", copyOfObject],
  ["formSchema", orNull((value) => structuredClone(value))],
  ["resize", copyOfObject],
  ["hideOn", parseHideOn],
  ["source", orNull(stringValue)],
  ["selector", orNull(stringValue)],
  ["liveUrl", orNull(stringValue)],
];

/** Every layer has these; without a border or a stack they are null. */
const NULLABLE: ReadonlySet<string> = new Set<keyof DesignNode>(["border", "stack"]);

/** Sets a property or takes it away; answers whether that made a difference. */
function assign(node: DesignNode, field: keyof DesignNode, value: unknown): boolean {
  const target = node as unknown as JsonObject;
  if (value === undefined) return false;
  if (value === null && !NULLABLE.has(field)) {
    if (target[field] === undefined) return false;
    delete target[field];
    return true;
  }
  if (JSON.stringify(target[field]) === JSON.stringify(value)) return false;
  target[field] = value;
  return true;
}

/** The fields of a patch, wherever the agent put them. */
function flatten(input: JsonObject): JsonObject {
  const patch = { ...input };
  for (const wrapper of ["patch", "changes", "fields"]) if (isObject(patch[wrapper])) Object.assign(patch, patch[wrapper]);
  if (patch.w !== undefined) patch.width ??= patch.w;
  if (patch.h !== undefined) patch.height ??= patch.h;
  return patch;
}

/** Applies the editable node fields of a patch; returns which properties changed. */
export function applyNodePatch(node: DesignNode, input: JsonObject): AppliedPatch {
  const patch = flatten(input);
  const result: AppliedPatch = { changed: [] };
  const changed = new Set<string>();

  const parent = [patch.parent, patch.parentId, patch.into].find((value) => value !== undefined);
  if (parent !== undefined) {
    result.hasParent = true;
    result.parentId = parent === null || parent === "" ? null : stringValue(parent, "parent");
    changed.add("parent");
  }
  if (patch.index !== undefined) {
    result.hasIndex = true;
    result.index = Math.trunc(numberValue(patch.index, "index"));
    changed.add("index");
  }
  for (const [name, read, target = name as keyof DesignNode] of FIELDS) {
    if (patch[name] === undefined) continue;
    const field = typeof target === "function" ? target(node) : target;
    if (assign(node, field, read(patch[name], name))) changed.add(field);
  }
  return { ...result, changed: [...changed] };
}
