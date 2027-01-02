// What a design says about the look of an app: colors, typography and corners.

import { componentOf, type Component } from "../../core/components/components.ts";
import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { walkNodes } from "../../core/design/tree.ts";
import { textStyles, type TextStyle } from "./text-styles.ts";
import { type ColorRole, colorOf, isDarkColor, type ThemeColor, themeColors } from "./theme-colors.ts";

export interface DesignTheme {
  name: string;
  mode: "light" | "dark";
  colors: ThemeColor[];
  fontFamily: string | null;
  textStyles: TextStyle[];
  /** Corners in px; left out for kinds of components the design does not have. */
  radius: { field?: number; box?: number };
  /** Weight of the labels on buttons. */
  buttonWeight: number | null;
}

const FIELDS: ReadonlySet<Component | null> = new Set<Component>(["button", "input", "textarea", "select", "autocomplete", "number-field", "date-picker"]);
const BOXES: ReadonlySet<Component | null> = new Set<Component>(["card", "dialog", "table", "list", "menu"]);
/** From here on a corner is meant to be round, whatever the size. */
const ROUND = 100;

/** The most frequent value; of equally frequent ones the first. */
function mostCommon<T>(values: readonly T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export const colorWithRole = ({ colors }: DesignTheme, role: ColorRole): ThemeColor | undefined => colors.find((color) => color.role === role);

/** Letters, digits and what separates families; everything else could end the declaration it is written in. */
export const safeFontFamily = (family: string): string => family.replace(/[^\p{L}\p{N}\s,'"_-]/gu, "").replaceAll('"', "'");

/** Answers for the colors layers have: "#rrggbb", "@token" or "none". */
export interface Colors {
  /** The color itself, with references resolved. */
  value(color: string): string;
  token(color: string): ThemeColor | undefined;
}

export function colorsOf(doc: DesignDoc, { colors }: DesignTheme): Colors {
  const byToken = new Map(colors.map((color) => [`@${color.token}`, color]));
  return { value: (color) => byToken.get(color)?.value ?? colorOf(doc, color), token: (color) => byToken.get(color) };
}

export function readTheme(doc: DesignDoc): DesignTheme {
  const texts: DesignNode[] = [];
  const fields: DesignNode[] = [];
  const boxes: DesignNode[] = [];
  const buttonWeights: number[] = [];
  walkNodes(doc.root, (node, _parent, depth) => {
    if (!node.visible) return;
    if (node.type === "text") texts.push(node);
    const component = componentOf(node, depth === 0);
    if (component === "button") for (const child of node.children) if (child.type === "text") buttonWeights.push(child.fontWeight);
    if (FIELDS.has(component)) fields.push(node);
    if (BOXES.has(component)) boxes.push(node);
  });
  const corner = (nodes: DesignNode[]): number | undefined => mostCommon(nodes.map(({ radius }) => radius).filter((radius) => radius < ROUND));
  const colors = themeColors(doc);
  const background = colors.find(({ role }) => role === "background")?.value ?? mostCommon(doc.root.flatMap(({ fill }) => (fill === "none" ? [] : [fill])));
  const field = corner(fields);
  const box = corner(boxes);
  return {
    name: doc.name.trim() || "Untitled",
    mode: background !== undefined && isDarkColor(colorOf(doc, background)) ? "dark" : "light",
    colors,
    fontFamily: safeFontFamily(mostCommon(texts.flatMap(({ fontFamily }) => (fontFamily ? [fontFamily] : []))) ?? "") || null,
    textStyles: textStyles(texts),
    radius: { ...(field === undefined ? {} : { field }), ...(box === undefined ? {} : { box }) },
    buttonWeight: mostCommon(buttonWeights) ?? null,
  };
}
