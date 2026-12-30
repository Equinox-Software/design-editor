// What a component lets its copies set, and how such a value reaches the layer it is for.

import type { DesignNode, ComponentProperty } from "../design/model.ts";
import { isSame, isScalar, type Scalar } from "../../shared/json.ts";

/** Readable, unique names for the layers inside a component, e.g. "Row > Label#2". */
export function partKeys(master: DesignNode): Map<string, DesignNode> {
  const keys = new Map<string, DesignNode>();
  const visit = (node: DesignNode, prefix: string): void => {
    for (const child of node.children) {
      const base = prefix ? `${prefix} > ${child.name}` : child.name;
      let key = base;
      for (let count = 2; keys.has(key); count += 1) key = `${base}#${count}`;
      keys.set(key, child);
      visit(child, key);
    }
  };
  visit(master, "");
  return keys;
}

const FIELD_OF_TYPE: Record<ComponentProperty["type"], keyof DesignNode> = {
  text: "text",
  image: "image",
  color: "fill",
  boolean: "visible",
  size: "fontSize",
};

/** The field of a layer that a property sets. */
export function propertyField({ type, field }: ComponentProperty): string {
  if (field === "width") return "w";
  if (field === "height") return "h";
  return field || FIELD_OF_TYPE[type];
}

const SIZE_PRESETS: Record<string, number> = {
  xs: 10,
  small: 12,
  sm: 12,
  medium: 16,
  md: 16,
  large: 24,
  lg: 24,
  xl: 32,
};

function booleanValue({ values }: ComponentProperty, value: Scalar): unknown {
  const mapped = values?.[value === true ? "true" : "false"] ?? values?.[String(value)];
  if (mapped !== undefined) return mapped;
  return typeof value === "boolean" ? value : value !== "false" && value !== "" && value !== 0;
}

const IS_NUMBER = /^-?\d+(?:\.\d+)?$/;

function sizeValue({ values }: ComponentProperty, value: Scalar): unknown {
  const mapped = values?.[String(value)];
  if (mapped !== undefined || typeof value !== "string") return mapped ?? value;
  return IS_NUMBER.test(value) ? Number(value) : (SIZE_PRESETS[value.toLowerCase()] ?? value);
}

function resolvedValue(property: ComponentProperty, value: Scalar): unknown {
  if (property.type === "boolean") return booleanValue(property, value);
  if (property.type === "size") return sizeValue(property, value);
  return String(value);
}

const NUMERIC_FIELDS: ReadonlySet<string> = new Set<keyof DesignNode>([
  "w",
  "h",
  "x",
  "y",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "opacity",
  "radius",
  "minW",
  "maxW",
  "minH",
  "maxH",
]);

/** The range of a field that cannot take every number. */
const LIMITS: Record<string, readonly [least: number, most: number]> = {
  w: [1, Infinity],
  h: [1, Infinity],
  fontSize: [1, Infinity],
  lineHeight: [0.5, Infinity],
  opacity: [0, 1],
};

/** Sets what a property stands for on the layer it targets. */
export function setProperty(node: DesignNode, property: ComponentProperty, given: Scalar): void {
  const field = propertyField(property);
  let value = resolvedValue(property, given);
  if (NUMERIC_FIELDS.has(field) && typeof value === "string" && IS_NUMBER.test(value)) value = Number(value);
  if (field === "visible") value = Boolean(value);
  if (field === "w" || field === "h") value = Number(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return;
    const [least, most] = LIMITS[field] ?? [-Infinity, Infinity];
    value = Math.max(least, Math.min(most, value));
  }
  Object.assign(node, { [field]: value });
}

const targetOf = ({ part }: ComponentProperty, root: DesignNode, keys: Map<string, DesignNode>): DesignNode | undefined => (part ? keys.get(part) : root);

/**
 * A master with its declared property defaults and a copy's property values
 * applied, without touching explicit per-layer overrides.
 */
export function applyComponentProperties(master: DesignNode, props?: Record<string, Scalar | undefined>): DesignNode {
  const copy = structuredClone(master);
  if (!master.properties?.length) return copy;
  const keys = partKeys(copy);
  for (const property of master.properties) {
    const value = props?.[property.name] ?? property.default;
    const target = targetOf(property, copy, keys);
    if (value !== undefined && target) setProperty(target, property, value);
  }
  return copy;
}

const isClose = (a: unknown, b: unknown): boolean => isSame(a, b) || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-6);

/** Keeps a property default in step when the layer it targets is edited on the main version. */
export function syncPropertyDefaults(before: DesignNode, master: DesignNode): void {
  if (!master.properties?.length) return;
  const oldKeys = partKeys(before);
  const newKeys = partKeys(master);
  for (const property of master.properties) {
    const field = propertyField(property) as keyof DesignNode;
    const oldValue = targetOf(property, before, oldKeys)?.[field];
    const newValue = targetOf(property, master, newKeys)?.[field];
    if (property.default === undefined || oldValue === undefined || isSame(oldValue, newValue)) continue;
    if (isScalar(newValue) && isClose(oldValue, resolvedValue(property, property.default))) property.default = newValue;
  }
}
