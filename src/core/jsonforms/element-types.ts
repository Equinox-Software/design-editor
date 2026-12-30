// The kinds of JSONForms elements a layer can stand for, and what new ones start with.

import type { DesignNode, JsonFormsElement } from "../design/model.ts";

const FORM_TYPES = ["Control", "VerticalLayout", "HorizontalLayout", "Group", "Categorization", "Category"];
/** Element types only server-driven modules have. */
export const MODULE_TYPES: readonly string[] = ["Button", "Modal", "Icon", "Image"];

const FORM_CHILDREN = ["Control", "HorizontalLayout", "VerticalLayout", "Group", "Label"] as const;
const MODULE_CHILDREN = ["Button", "Modal"] as const;
export type ChildType = (typeof FORM_CHILDREN | typeof MODULE_CHILDREN)[number];

/** What a layer can be bound to. */
export function elementTypesFor(node: DesignNode, isModule: boolean): string[] {
  if (node.type === "text") return ["Label"];
  return isModule ? [...FORM_TYPES, ...MODULE_TYPES] : [...FORM_TYPES];
}

/** What can be added to a layout. */
export const childTypes = (isModule: boolean): readonly ChildType[] => (isModule ? [...FORM_CHILDREN, ...MODULE_CHILDREN] : FORM_CHILDREN);

/** What a new element of a module starts with. */
export function newModulePart(type: ChildType): Partial<JsonFormsElement> {
  if (type === "Control") return { label: "Field" };
  if (type === "Button") return { label: "Button", options: { id: "button", icon: "LaunchIcon", route: "" } };
  if (type === "Modal") return { label: "Dialog" };
  if (type === "Label") return { text: "Label" };
  return {};
}
