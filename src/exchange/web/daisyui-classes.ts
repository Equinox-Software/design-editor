// The classes of Tailwind CSS for the places, boxes and texts of a design.

import { clipsContent, DEVICES, type DesignNode, type Device } from "../../core/design/model.ts";
import { DEFAULT_LINE_HEIGHT } from "../../core/design/text-metrics.ts";
import type { Arranged, Flow, Place, Side } from "./arrange.ts";
import { daisyNames } from "./daisyui-theme.ts";
import { type Colors, type DesignTheme, safeFontFamily } from "./design-theme.ts";
import type { Layer } from "./layer.ts";
import { rounded } from "./names.ts";
import { styleFor } from "./text-styles.ts";

/** A value of its own between brackets, where spaces are written as "_". */
const own = (value: string): string => `[${value.replaceAll("_", "\\_").replace(/\s+/g, "_")}]`;

/** Steps of 4 px, as Tailwind CSS counts lengths, or px for what lies between quarter steps. */
const steps = (px: number): string => (Number.isInteger(px) ? String(px / 4) : own(`${rounded(px)}px`));

const ITEMS: Record<Side, string> = { start: "items-start", center: "items-center", end: "items-end", stretch: "" };
const SELF: Record<Side, string> = { start: "self-start", center: "self-center", end: "self-end", stretch: "self-stretch" };
const JUSTIFY: Record<Flow["justify"], string> = { start: "", center: "justify-center", end: "justify-end", between: "justify-between" };
const FIT = { contain: "object-contain", cover: "object-cover", fill: "object-fill" } as const;
const HIDDEN_ON: Record<Device, string> = { phone: "max-[600px]:hidden", tablet: "min-[600px]:max-[1024px]:hidden", desktop: "min-[1024px]:hidden" };
const RADII: Record<number, string> = {
  2: "rounded-xs",
  4: "rounded-sm",
  6: "rounded-md",
  8: "rounded-lg",
  12: "rounded-xl",
  16: "rounded-2xl",
  24: "rounded-3xl",
};
const WEIGHTS: Record<number, string> = {
  300: "font-light",
  400: "font-normal",
  500: "font-medium",
  600: "font-semibold",
  700: "font-bold",
  800: "font-extrabold",
};

export const imagePath = (name: string): string => `/images/${encodeURIComponent(name)}`;
export const classes = (...names: Array<string | false | null | undefined | readonly string[]>): string => names.flat().filter(Boolean).join(" ");

export interface DaisyClasses {
  /** A color after "bg", "text" or "border": "bg-primary", or "bg-[#F2B84B]" for one that is no token. */
  color(utility: string, value: string): string;
  place(place: Place, node?: DesignNode): string[];
  flow(arranged: Arranged): string[];
  padding(pad: Flow["pad"]): string[];
  paint(layer: Layer): string[];
  text(node: DesignNode, ink: string): string[];
  fit(node: DesignNode): string;
  width(px: number): string;
  size(w: number, h: number): string;
}

function padding({ top, right, bottom, left }: Flow["pad"]): string[] {
  const side = (name: string, px: number): string => (px ? `${name}-${steps(px)}` : "");
  if (top === bottom && left === right) return top === left ? [side("p", top)] : [side("px", left), side("py", top)];
  return [side("pt", top), side("pr", right), side("pb", bottom), side("pl", left)];
}

export function daisyClasses(theme: DesignTheme, colors: Colors): DaisyClasses {
  const names = daisyNames(theme);
  const color = (utility: string, value: string): string => {
    const token = colors.token(value);
    return `${utility}-${token ? names.get(token.token) : own(colors.value(value))}`;
  };
  const radius = ({ node, w, h }: Layer): string => {
    if (node.type === "ellipse" && Math.round(w) !== Math.round(h)) return "rounded-[50%]";
    if (node.type === "ellipse" || (node.radius > 0 && node.radius >= Math.min(w, h) / 2)) return "rounded-full";
    if (!node.radius) return "";
    if (node.radius === theme.radius.box) return "rounded-box";
    if (node.radius === theme.radius.field) return "rounded-field";
    return RADII[node.radius] ?? `rounded-${own(`${rounded(node.radius)}px`)}`;
  };
  return {
    color,
    padding,
    fit: (node) => FIT[node.imageFit ?? "cover"],
    width: (px) => `w-${steps(Math.round(px))}`,
    size: (w, h) => (Math.round(w) === Math.round(h) ? `size-${steps(Math.round(w))}` : `w-${steps(Math.round(w))} h-${steps(Math.round(h))}`),
    place: ({ width, maxWidth, height, minHeight, grows, keepsWidth, align, marginTop, marginLeft, marginRight, at }, node) => [
      at ? `absolute top-${steps(at.y)} left-${steps(at.x)}` : "",
      grows ? "min-w-0 flex-1" : "",
      typeof width === "number" ? `w-${steps(width)}` : "",
      typeof width === "number" ? (keepsWidth ? "shrink-0" : at || width < 200 ? "" : "max-w-full") : "",
      maxWidth ? `max-w-${steps(maxWidth)}` : "",
      node?.minW ? `min-w-${steps(node.minW)}` : "",
      node?.maxW ? `max-w-${steps(node.maxW)}` : "",
      height === undefined ? "" : `h-${steps(height)}`,
      (minHeight ?? node?.minH) ? `min-h-${steps((minHeight ?? node?.minH)!)}` : "",
      node?.maxH ? `max-h-${steps(node.maxH)}` : "",
      align ? SELF[align] : "",
      marginTop ? `mt-${steps(marginTop)}` : "",
      marginLeft === undefined ? "" : marginLeft === "auto" ? "ml-auto" : `ml-${steps(marginLeft)}`,
      marginRight ? `mr-${steps(marginRight)}` : "",
      ...DEVICES.filter((device) => node?.hideOn?.includes(device)).map((device) => HIDDEN_ON[device]),
    ],
    flow: ({ flow, parts, minHeight }) => [
      parts.some(({ place }) => place.at) ? "relative" : "",
      ...(flow.dir === "layers" || parts.length === 0
        ? []
        : flow.column
          ? ["grid", `grid-cols-${own(`repeat(auto-fill,${flow.column.grows ? `minmax(${flow.column.width}px,1fr)` : `${flow.column.width}px`})`)}`]
          : ["flex", flow.dir === "column" ? "flex-col" : "", flow.wraps ? "flex-wrap" : "", ITEMS[flow.align], JUSTIFY[flow.justify]]),
      flow.gap && parts.length > 1 ? `gap-${steps(flow.gap)}` : "",
      ...padding(flow.pad),
      minHeight ? `min-h-${steps(minHeight)}` : "",
    ],
    paint(layer) {
      const { node, children } = layer;
      const { border, shadow } = node;
      const isClipping = node.radius > 0 && clipsContent(node) && children.some((child) => child.x < node.radius / 4 && child.node.fill !== "none");
      return [
        node.fill === "none" ? "" : color("bg", node.fill),
        node.image ? `bg-${own(`url("${imagePath(node.image)}")`)} bg-cover bg-center` : "",
        border ? `${border.width === 1 ? "border" : `border-${own(`${rounded(border.width)}px`)}`} ${color("border", border.color)}` : "",
        radius(layer),
        shadow ? `shadow-${own(`${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${colors.value(shadow.color)}`)}` : "",
        node.opacity < 1 ? `opacity-${rounded(node.opacity * 100)}` : "",
        isClipping ? "overflow-hidden" : "",
      ];
    },
    text(node, ink) {
      const role = styleFor(theme.textStyles, node);
      const style = theme.textStyles.find((candidate) => candidate.role === role);
      const { fontSize, fontWeight, lineHeight = DEFAULT_LINE_HEIGHT, letterSpacing, fontFamily, opacity } = node;
      return [
        `text-${role}`,
        fontSize === style?.size ? "" : `text-${own(`${rounded(fontSize)}px`)}`,
        fontWeight === style?.weight ? "" : (WEIGHTS[fontWeight] ?? `font-${own(String(fontWeight))}`),
        lineHeight === style?.lineHeight ? "" : `leading-${own(String(rounded(lineHeight)))}`,
        letterSpacing ? `tracking-${own(`${rounded(letterSpacing)}px`)}` : "",
        fontFamily && safeFontFamily(fontFamily) !== theme.fontFamily ? `font-${own(safeFontFamily(fontFamily))}` : "",
        colors.value(node.textColor) === colors.value(ink) ? "" : color("text", node.textColor),
        opacity < 1 ? `opacity-${rounded(opacity * 100)}` : "",
      ];
    },
  };
}
