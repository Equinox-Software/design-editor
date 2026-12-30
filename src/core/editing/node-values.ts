// Reads values agents pass for the properties of a layer, and says what is wrong with them.
// Where a property can be taken away, null stands for a layer without it.

import type {
  Border,
  BoxShadow,
  ComponentProperty,
  DesignNode,
  IconRef,
  NodeLink,
  NodeType,
  ScreenMeta,
  SizingMode,
  StackLayout,
  TextRun,
} from "../design/model.ts";
import { isObject, isScalar, type JsonObject, type Scalar } from "../../shared/json.ts";
import { readComponentProperty, readRun } from "../format/json-values.ts";
import { IMAGE_FITS, isNodeType, isOneOf, NODE_TYPES, SIZING_MODES, STACK_ALIGNS, STACK_JUSTIFIES } from "../format/words.ts";
import { isMuiVariant, MUI_VARIANTS, muiIcon } from "../icons/mui-icons.ts";
import { parseIconRef } from "../icons/icon-ref.ts";
import type { Outcome } from "../flow/links.ts";

function refuse(message: string): never {
  throw new Error(message);
}

export function numberValue(value: unknown, field: string): number {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  return Number.isFinite(number) ? number : refuse(`${field} must be a number`);
}

export function stringValue(value: unknown, field: string): string {
  return typeof value === "string" ? value : refuse(`${field} must be a string`);
}

function sizeValue(value: unknown, field: string): number {
  const size = numberValue(value, field);
  return size < 0 ? refuse(`${field} must be at least 0`) : size;
}

export function parseNodeType(value: unknown): NodeType {
  return typeof value === "string" && isNodeType(value) ? value : refuse(`type must be one of ${NODE_TYPES.join(", ")}`);
}

export function parseBorder(value: unknown): Border | null {
  if (value === null) return null;
  if (!isObject(value)) return refuse("border must be { color, width } or null");
  return { color: stringValue(value.color, "border.color"), width: value.width === undefined ? 1 : sizeValue(value.width, "border.width") };
}

export function parseShadow(value: unknown): BoxShadow | null {
  if (value === null) return null;
  if (!isObject(value)) return refuse("shadow must be { x, y, blur, spread, color } or null");
  const x = numberValue(value.x ?? 0, "shadow.x");
  const y = numberValue(value.y ?? 0, "shadow.y");
  const blur = numberValue(value.blur ?? 0, "shadow.blur");
  const spread = numberValue(value.spread ?? 0, "shadow.spread");
  const color = stringValue(value.color, "shadow.color");
  if (blur < 0) refuse("shadow.blur must be at least 0");
  return { x, y, blur, spread, color };
}

export function parseStack(value: unknown): StackLayout | null {
  if (value === null) return null;
  if (!isObject(value)) return refuse("stack must be { dir, gap, pad } or null");
  const { dir, align, justify } = value;
  if (dir !== "row" && dir !== "column") return refuse('stack.dir must be "row" or "column"');
  const gap = numberValue(value.gap ?? 0, "stack.gap");
  const pad = numberValue(value.pad ?? 0, "stack.pad");
  if (gap < 0 || pad < 0) refuse("stack.gap and stack.pad must be at least 0");
  const result: StackLayout = { dir, gap, pad, ...(value.wrap === true ? { wrap: true } : {}) };
  if (align !== undefined) {
    if (!isOneOf(STACK_ALIGNS, String(align))) refuse("stack.align must be start, center, end or stretch");
    result.align = align as StackLayout["align"];
  }
  if (justify !== undefined) {
    if (!isOneOf(STACK_JUSTIFIES, String(justify))) refuse("stack.justify must be start, center, end or between");
    result.justify = justify as StackLayout["justify"];
  }
  for (const side of ["padTop", "padRight", "padBottom", "padLeft"] as const) {
    const amount = value[side] ?? null;
    if (amount !== null) result[side] = sizeValue(amount, `stack.${side}`);
  }
  return result;
}

function sizingMode(value: unknown): SizingMode {
  const mode = value ?? "fixed";
  return isOneOf(SIZING_MODES, mode as string) ? (mode as SizingMode) : refuse(`unknown sizing mode "${String(mode)}"`);
}

export function parseSizing(value: unknown): DesignNode["sizing"] | null {
  if (value === null) return null;
  let modes: unknown[];
  if (typeof value === "string") {
    modes = value.trim().split(/\s+/).filter(Boolean);
    if (modes.length < 1 || modes.length > 2) refuse('sizing must be "fixed", "fill" or "hug", optionally twice');
  } else if (isObject(value)) modes = [value.x, value.y];
  else return refuse("sizing must be a mode string or { x, y }");
  const x = sizingMode(modes[0]);
  const y = sizingMode(modes[1]);
  if (x === "fixed" && y === "fixed") return null;
  return { ...(x === "fixed" ? {} : { x }), ...(y === "fixed" ? {} : { y }) };
}

export function parseRuns(value: unknown): TextRun[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) return refuse("runs must be a list of { text, bold?, color?, link? }");
  return value.length > 0 ? value.map((entry) => readRun(entry, refuse)) : null;
}

export function parseImageFit(value: unknown): unknown {
  if (value === null || value === "contain") return null;
  return isOneOf(IMAGE_FITS, String(value)) ? value : refuse('imageFit must be "contain", "cover" or "fill"');
}

export function parseImageFocus(value: unknown): DesignNode["imageFocus"] | null {
  if (value === null) return null;
  if (!isObject(value)) return refuse("imageFocus must be { x, y } in 0..1");
  const x = numberValue(value.x, "imageFocus.x");
  const y = numberValue(value.y, "imageFocus.y");
  if (x < 0 || x > 1 || y < 0 || y > 1) refuse("imageFocus values must be between 0 and 1");
  return x === 0.5 && y === 0.5 ? null : { x, y };
}

export function parseImageCrop(value: unknown): DesignNode["imageCrop"] | null {
  if (value === null) return null;
  let parts: number[];
  if (typeof value === "string") parts = value.trim().split(/\s+/).map(Number);
  else if (isObject(value)) parts = ["x", "y", "w", "h"].map((side) => numberValue(value[side], `imageCrop.${side}`));
  else return refuse("imageCrop must be { x, y, w, h } or null");
  if (parts.length !== 4 || !parts.every(Number.isFinite)) refuse("imageCrop needs four numbers x y w h");
  const [x, y, w, h] = parts;
  if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 1.0001 || y + h > 1.0001) refuse("imageCrop must stay inside the image (0..1)");
  return { x, y, w, h };
}

const scalarsOf = (value: JsonObject): Record<string, Scalar> =>
  Object.fromEntries(Object.entries(value).filter((entry): entry is [string, Scalar] => isScalar(entry[1])));

export function parseComponentProperties(value: unknown): ComponentProperty[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) return refuse("properties must be a list of component property objects");
  const properties = value.map((entry) => {
    const property = readComponentProperty(entry, refuse);
    return property.values ? { ...property, values: scalarsOf(property.values) } : property;
  });
  return properties.length > 0 ? properties : null;
}

export function parseProps(value: unknown): DesignNode["props"] | null {
  if (value === null) return null;
  if (!isObject(value)) return refuse("props must be an object of text, number or boolean values");
  const props = scalarsOf(value);
  return Object.keys(props).length > 0 ? props : null;
}

function parseOutcome(value: unknown): Outcome {
  if (!isObject(value)) return refuse("link must be { screen, state?, when?, or? } or null");
  const screen = stringValue(value.screen, "link.screen").trim();
  if (!screen) refuse("link.screen must not be empty");
  const state = String(value.state ?? "").trim();
  const when = String(value.when ?? "").trim();
  return { screen, ...(state ? { state } : {}), ...(when ? { when } : {}) };
}

export function parseLink(value: unknown): NodeLink | null {
  if (value === null) return null;
  const first = parseOutcome(value);
  const others = (value as { or?: unknown }).or ?? [];
  if (!Array.isArray(others)) return refuse("link.or must be a list of { screen, state?, when? }");
  return others.length > 0 ? { ...first, or: others.map(parseOutcome) } : first;
}

export function parseScreen(value: unknown): ScreenMeta | null {
  if (value === null) return null;
  if (!isObject(value)) return refuse("screen must be { id?, state?, start? } or null");
  const word = (given: unknown): string | undefined => (given === null ? undefined : String(given).trim() || undefined);
  const meta: ScreenMeta = {};
  if (value.id !== undefined) meta.id = word(value.id);
  if (value.state !== undefined) meta.state = word(value.state);
  if (value.start !== undefined) meta.start = value.start === true;
  return meta;
}

export function parseIcon(value: unknown): IconRef | null {
  if (value === null) return null;
  if (typeof value === "string") return parseIconRef(value) ?? refuse(`invalid icon "${value}"`);
  if (!isObject(value)) return refuse("icon must be a name or an icon reference object");
  const { library, variant } = value;
  if (library === "mui") {
    const name = stringValue(value.name, "icon.name");
    if (variant !== undefined && !isMuiVariant(variant)) return refuse(`icon.variant must be one of ${MUI_VARIANTS.join(", ")}`);
    return muiIcon(name, variant);
  }
  if (library !== "iconify" && library !== undefined) refuse('icon.library must be "mui" or "iconify"');
  return { set: stringValue(value.set, "icon.set"), name: stringValue(value.name, "icon.name") };
}
