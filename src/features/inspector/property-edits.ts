// Changes to the properties of a component, without anything of the page.

import { partKeys } from "../../core/components/component-properties.ts";
import type { ComponentProperty, DesignDoc, DesignNode } from "../../core/design/model.ts";
import { walkNodes } from "../../core/design/tree.ts";

type PropertyValue = string | number | boolean;

/** Renames a property of a main version, and the values its copies have for it. */
export function renameProperty(doc: DesignDoc, master: DesignNode, index: number, next: string): void {
  const property = master.properties?.[index];
  if (!property) return;
  const old = property.name;
  property.name = next;
  walkNodes(doc.root, (node) => {
    if (node.instance !== master.master || !node.props || !(old in node.props)) return;
    const { [old]: value, ...props } = node.props;
    node.props = { ...props, [next]: value };
  });
}

function unusedName({ properties = [] }: DesignNode, wanted: string): string {
  const taken = new Set(properties.map((property) => property.name));
  let name = wanted;
  for (let count = 2; taken.has(name); count += 1) name = `${wanted} ${count}`;
  return name;
}

/** The property to begin with: the first text of the component, or its color when it has none. */
export function suggestProperty(master: DesignNode): ComponentProperty {
  const text = [...partKeys(master)].find(([, part]) => part.type === "text");
  if (text) return { name: unusedName(master, "label"), type: "text", part: text[0], default: text[1].text ?? "" };
  return { name: unusedName(master, "color"), type: "color", default: master.fill === "none" ? "#000000" : master.fill };
}

const isValue = (value: unknown): value is PropertyValue => typeof value === "string" || typeof value === "number" || typeof value === "boolean";

/** Reads the values that stand for the options, such as `{"small":12}`; null when it is something else. */
export function readValues(json: string): Record<string, PropertyValue> | null {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, PropertyValue] => isValue(entry[1])));
  } catch {
    return null;
  }
}

export const readOptions = (list: string): string[] =>
  list
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

/** Sets a field of a property, or removes it when there is nothing in it. */
export function setOrRemove<K extends "part" | "field" | "default" | "options" | "values">(
  property: ComponentProperty,
  key: K,
  value: ComponentProperty[K] | undefined | "",
): void {
  if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) delete property[key];
  else property[key] = value;
}
