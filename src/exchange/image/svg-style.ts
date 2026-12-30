// The colors, lines and text styles SVG elements inherit from the ones around them.

import { styleMap, type XmlNode } from "./xml.ts";

export interface InheritedStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
  fontSize: number;
  fontWeight: number;
  fontFamily?: string;
  textAnchor: "start" | "middle" | "end";
}

const NAMED_COLORS: Record<string, string> = {
  black: "#000000",
  white: "#FFFFFF",
  red: "#FF0000",
  green: "#008000",
  blue: "#0000FF",
  yellow: "#FFFF00",
  orange: "#FFA500",
  purple: "#800080",
  gray: "#808080",
  grey: "#808080",
  silver: "#C0C0C0",
  navy: "#000080",
  teal: "#008080",
  maroon: "#800000",
  olive: "#808000",
  lime: "#00FF00",
  aqua: "#00FFFF",
  cyan: "#00FFFF",
  fuchsia: "#FF00FF",
  magenta: "#FF00FF",
  transparent: "none",
};

export function parseNumber(value: string | undefined, fallback = 0): number {
  if (!value) return fallback;
  const match = /-?\d*\.?\d+(?:e[-+]?\d+)?/i.exec(value);
  return match ? Number(match[0]) : fallback;
}

export function parseLength(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(-?\d*\.?\d+)(px|pt|mm|cm|in|%)?\s*$/i.exec(value);
  if (!match) return null;
  const number = Number(match[1]);
  if (!Number.isFinite(number)) return null;
  if (match[2] === "pt") return (number * 4) / 3;
  if (match[2] === "%") return null;
  return number;
}

function parseColor(value: string | undefined, style: InheritedStyle): string | null {
  if (value === undefined) return null;
  const token = value.trim();
  if (!token || token === "none" || token === "transparent") return "none";
  if (token === "currentColor") return style.fill === "none" ? "#000000" : style.fill;
  if (/^url\(/i.test(token)) return null;
  if (/^#[0-9a-f]{3,8}$/i.test(token)) return token;
  if (/^rgba?\(/i.test(token)) return token;
  const named = NAMED_COLORS[token.toLowerCase()];
  return named ?? "#000000";
}

export const BASE_STYLE: InheritedStyle = {
  fill: "#000000",
  stroke: "none",
  strokeWidth: 1,
  opacity: 1,
  fillOpacity: 1,
  strokeOpacity: 1,
  fontSize: 16,
  fontWeight: 400,
  textAnchor: "start",
};

/** The style of an element with what it inherits from the ones around it. */
export function styleOf(node: XmlNode, parent: InheritedStyle): InheritedStyle {
  const inline = styleMap(node.attrs);
  const read = (name: string): string | undefined => inline[name] ?? node.attrs[name];
  const color = (name: "fill" | "stroke"): string => (read(name) === undefined ? parent[name] : (parseColor(read(name), parent) ?? "none"));
  const opacity = (name: string): number => (read(name) === undefined ? 1 : Math.max(0, Math.min(1, parseNumber(read(name), 1))));
  const strokeWidth = read("stroke-width");
  const fontWeight = Number(read("font-weight"));
  const anchor = read("text-anchor");
  return {
    fill: color("fill"),
    stroke: color("stroke"),
    strokeWidth: strokeWidth === undefined ? parent.strokeWidth : Math.max(0, parseNumber(strokeWidth, 1)),
    opacity: parent.opacity * opacity("opacity"),
    fillOpacity: parent.fillOpacity * opacity("fill-opacity"),
    strokeOpacity: parent.strokeOpacity * opacity("stroke-opacity"),
    fontSize: parseLength(read("font-size")) ?? parent.fontSize,
    fontWeight: Number.isFinite(fontWeight) && fontWeight > 0 ? fontWeight : parent.fontWeight,
    fontFamily: read("font-family") ?? parent.fontFamily,
    textAnchor: anchor === "middle" || anchor === "end" || anchor === "start" ? anchor : parent.textAnchor,
  };
}
