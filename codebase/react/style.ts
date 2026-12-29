// Turns `sx`, inline styles, props and Tailwind classes into one box style.

import type { Border, BoxShadow } from "../../src/core/model.ts";
import { type JsxElement, readObjectExpression } from "./jsx-tree.ts";
import { attrOf, attrPrimitive, boolAttr, primitiveRaw, type RenderContext, stringAttrText } from "./context.ts";
import { resolveThemeColor } from "./theme.ts";

export interface BoxStyle {
  dir?: "row" | "column";
  wrap: boolean;
  grid: boolean;
  columns?: number;
  gap?: number;
  pad: [number, number, number, number];
  fill?: string;
  border?: Border | null;
  shadow?: BoxShadow | null;
  radius?: number;
  color?: string;
  fontSize?: number;
  fontWeight?: number;
  textAlign?: "left" | "center" | "right";
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  flex?: number;
  width?: number;
  widthPercent?: number;
  fullWidth: boolean;
  height?: number;
  hidden: boolean;
  opacity?: number;
  classes: string[];
}

export function emptyStyle(): BoxStyle {
  return { wrap: false, grid: false, pad: [0, 0, 0, 0], fullWidth: false, hidden: false, classes: [] };
}

function pxNumber(value: string | number | boolean | undefined, options: { spacing?: number; css?: boolean } = {}): number | undefined {
  if (value === undefined || typeof value === "boolean") return undefined;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return undefined;
    return value * (options.spacing ?? 1);
  }
  const text = value.trim();
  const match = text.match(/^(-?\d+(?:\.\d+)?)(px|rem|em|%|)$/);
  if (!match) return undefined;
  const number = Number(match[1]);
  const unit = match[2];
  if (unit === "%") return undefined;
  if (unit === "rem" || unit === "em") return number * 16;
  if (unit === "") {
    if (options.spacing !== undefined && !options.css) return number * options.spacing;
    return number;
  }
  return number;
}

function widthValue(value: string | number | boolean | undefined): { width?: number; widthPercent?: number; fullWidth?: boolean } {
  if (value === undefined || typeof value === "boolean") return {};
  if (typeof value === "number") return Number.isFinite(value) ? { width: value } : {};
  const text = value.trim();
  if (text === "100%" || text === "full") return { fullWidth: true, widthPercent: 100 };
  const percent = text.match(/^(\d+(?:\.\d+)?)%$/);
  if (percent) return { widthPercent: Number(percent[1]), ...(Number(percent[1]) >= 100 ? { fullWidth: true } : {}) };
  const px = pxNumber(text, { css: true });
  return px !== undefined ? { width: px } : {};
}

function parseShadow(token: string | undefined, ctx: RenderContext): BoxShadow | null | undefined {
  if (token === undefined) return undefined;
  const text = token.trim().replace(/^["']|["']$/g, "");
  if (!text) return undefined;
  if (text === "none") return null;
  if (/^(sm|md|lg|xl|2xl)$/.test(text) || text === "shadow") {
    const base = ctx.theme.cardShadow;
    if (text === "sm" || text === "shadow") return { ...base, y: 1, blur: 3, color: "#0000001A" };
    if (text === "lg") return { ...base, y: 6, blur: 16, color: "#00000024" };
    return base;
  }
  const numbers = [...text.matchAll(/(-?\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]));
  if (numbers.length >= 2) {
    const [x, y, blur = 0, spread = 0] = numbers;
    const colorToken = text
      .replace(/(-?\d+(?:\.\d+)?)px/g, "")
      .replace(/\b(?:solid|inset)\b/g, "")
      .trim()
      .split(/\s+/)
      .find(Boolean);
    const color = resolveThemeColor(colorToken, ctx) ?? ctx.theme.cardShadow.color;
    return { x, y, blur, spread, color: color === "none" ? "#00000000" : color };
  }
  return undefined;
}

function parseBorder(text: string | undefined, ctx: RenderContext): Border | null | undefined {
  if (text === undefined) return undefined;
  const value = text.trim().replace(/^["']|["']$/g, "");
  if (!value) return undefined;
  if (value === "none" || value === "0" || value === "0px") return null;
  const widthMatch = value.match(/(\d+(?:\.\d+)?)px/);
  const width = widthMatch ? Number(widthMatch[1]) : 1;
  const colorToken = value
    .replace(/\d+(?:\.\d+)?px/g, "")
    .replace(/\b(?:solid|dashed|dotted|double)\b/g, "")
    .trim()
    .split(/\s+/)
    .find(Boolean);
  const color = resolveThemeColor(colorToken, ctx) ?? ctx.theme.border;
  return { color: color === "none" ? ctx.theme.border : color, width };
}

function directionValue(value: string | number | boolean | undefined): "row" | "column" | undefined {
  if (value === "row" || value === "column") return value;
  if (value === "row-reverse" || value === "row") return "row";
  if (value === "column-reverse" || value === "column") return "column";
  return undefined;
}

function alignValue(value: string | number | boolean | undefined): BoxStyle["align"] {
  if (value === "center") return "center";
  if (value === "flex-end" || value === "end") return "end";
  if (value === "flex-start" || value === "start" || value === "baseline") return "start";
  if (value === "stretch") return "stretch";
  return undefined;
}

function justifyValue(value: string | number | boolean | undefined): BoxStyle["justify"] {
  if (value === "center") return "center";
  if (value === "flex-end" || value === "end" || value === "right") return "end";
  if (value === "space-between" || value === "between") return "between";
  if (value === "flex-start" || value === "start" || value === "left") return "start";
  return undefined;
}

export function textAlignValue(value: string | number | boolean | undefined): BoxStyle["textAlign"] {
  if (value === "center") return "center";
  if (value === "right" || value === "end") return "right";
  if (value === "left" || value === "start") return "left";
  return undefined;
}

function weightValue(value: string | number | boolean | undefined): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (value === "bold") return 700;
  if (value === "semibold" || value === "600") return 600;
  if (value === "medium" || value === "500") return 500;
  if (value === "normal" || value === "400") return 400;
  if (value === "light" || value === "300") return 300;
  if (typeof value === "string" && /^\d{3}$/.test(value)) return Number(value);
  return undefined;
}

function applyPadding(style: BoxStyle, key: string, value: number | undefined): void {
  if (value === undefined) return;
  if (key === "p" || key === "padding") style.pad = [value, value, value, value];
  else if (key === "px" || key === "paddingX" || key === "paddingInline") {
    style.pad[1] = value;
    style.pad[3] = value;
  } else if (key === "py" || key === "paddingY" || key === "paddingBlock") {
    style.pad[0] = value;
    style.pad[2] = value;
  } else if (key === "pt" || key === "paddingTop") style.pad[0] = value;
  else if (key === "pr" || key === "paddingRight") style.pad[1] = value;
  else if (key === "pb" || key === "paddingBottom") style.pad[2] = value;
  else if (key === "pl" || key === "paddingLeft") style.pad[3] = value;
}

function applyMapValue(style: BoxStyle, key: string, rawValue: string | number | boolean | undefined, ctx: RenderContext, mode: "sx" | "style"): void {
  if (rawValue === undefined) return;
  const spacing = mode === "sx" ? 8 : undefined;
  const css = mode === "style";
  switch (key) {
    case "display": {
      const value = String(rawValue);
      if (value === "flex" || value === "inline-flex") style.dir ??= "row";
      else if (value === "grid" || value === "inline-grid") style.grid = true;
      else if (value === "none") style.hidden = true;
      else if (value === "block" || value === "inline-block" || value === "inline") style.dir ??= "column";
      break;
    }
    case "flexDirection":
      style.dir = directionValue(rawValue) ?? style.dir;
      break;
    case "flexWrap":
      style.wrap = rawValue === "wrap" || rawValue === "wrap-reverse";
      break;
    case "flexFlow":
      if (String(rawValue).includes("row")) style.dir = "row";
      if (String(rawValue).includes("column")) style.dir = "column";
      break;
    case "gap":
    case "columnGap":
    case "rowGap": {
      const value = pxNumber(rawValue, { spacing, css });
      if (value !== undefined) style.gap = value;
      break;
    }
    case "gridTemplateColumns": {
      const text = String(rawValue);
      const repeat = text.match(/repeat\(\s*(\d+)/);
      if (repeat) style.columns = Number(repeat[1]);
      else style.columns = text.split(/\s+/).filter((part) => part && !part.includes("auto")).length || undefined;
      break;
    }
    case "p":
    case "px":
    case "py":
    case "pt":
    case "pb":
    case "pl":
    case "pr":
    case "padding":
    case "paddingX":
    case "paddingY":
    case "paddingTop":
    case "paddingRight":
    case "paddingBottom":
    case "paddingLeft":
    case "paddingInline":
    case "paddingBlock": {
      const isSpacingKey = /^(?:p|px|py|pt|pb|pl|pr)$/.test(key);
      applyPadding(style, key, pxNumber(rawValue, { spacing: isSpacingKey ? spacing : undefined, css: isSpacingKey ? false : css }));
      break;
    }
    case "bgcolor":
    case "backgroundColor":
    case "background": {
      const token = String(rawValue);
      if (!token.includes("(") || token.startsWith("rgba(") || token.startsWith("rgb(")) {
        const color = token.startsWith("linear-gradient") ? undefined : resolveThemeColor(token, ctx);
        if (color !== undefined) style.fill = color;
      }
      break;
    }
    case "color": {
      const color = resolveThemeColor(String(rawValue), ctx);
      if (color !== undefined) style.color = color;
      break;
    }
    case "borderRadius": {
      const value = pxNumber(rawValue, { spacing: 0, css: true });
      if (value !== undefined) style.radius = value;
      break;
    }
    case "border": {
      const parsed = parseBorder(String(rawValue), ctx);
      if (parsed !== undefined) style.border = parsed;
      break;
    }
    case "boxShadow": {
      const parsed = parseShadow(String(rawValue), ctx);
      if (parsed !== undefined) style.shadow = parsed;
      break;
    }
    case "fontSize": {
      const value = typeof rawValue === "number" ? rawValue : pxNumber(rawValue, { css: true });
      if (value !== undefined) style.fontSize = value;
      break;
    }
    case "fontWeight": {
      const value = weightValue(rawValue);
      if (value !== undefined) style.fontWeight = value;
      break;
    }
    case "textAlign": {
      const value = textAlignValue(rawValue);
      if (value) style.textAlign = value;
      break;
    }
    case "width": {
      const parsed = widthValue(rawValue);
      if (parsed.width !== undefined) style.width = parsed.width;
      if (parsed.widthPercent !== undefined) style.widthPercent = parsed.widthPercent;
      if (parsed.fullWidth) style.fullWidth = true;
      break;
    }
    case "height": {
      const value = typeof rawValue === "number" ? rawValue : pxNumber(rawValue, { css: true });
      if (value !== undefined) style.height = value;
      break;
    }
    case "flex":
    case "flexGrow": {
      if (typeof rawValue === "number") style.flex = rawValue;
      else if (typeof rawValue === "string") {
        if (rawValue === "none") style.flex = 0;
        else if (rawValue === "auto" || rawValue === "1") style.flex = 1;
        else if (/^\d+(?:\.\d+)?$/.test(rawValue)) style.flex = Number(rawValue);
        else if (/^\d+\s+\d+\s+/.test(rawValue)) style.flex = Number(rawValue.split(/\s+/)[0]) || 1;
      }
      break;
    }
    case "alignItems":
      style.align = alignValue(rawValue) ?? style.align;
      break;
    case "alignSelf": {
      if (rawValue === "center") style.align = "center";
      break;
    }
    case "justifyContent":
      style.justify = justifyValue(rawValue) ?? style.justify;
      break;
    case "opacity": {
      const value = typeof rawValue === "number" ? rawValue : Number(rawValue);
      if (Number.isFinite(value)) style.opacity = value;
      break;
    }
    case "overflow":
      break;
    case "hidden":
      if (rawValue === true) style.hidden = true;
      break;
    default:
      break;
  }
}

function applyDirectProps(style: BoxStyle, element: JsxElement, ctx: RenderContext): void {
  const keys = [
    "display",
    "flexDirection",
    "flexWrap",
    "gap",
    "columnGap",
    "rowGap",
    "p",
    "px",
    "py",
    "pt",
    "pb",
    "pl",
    "pr",
    "bgcolor",
    "color",
    "borderRadius",
    "fontSize",
    "fontWeight",
    "textAlign",
    "width",
    "height",
    "flex",
    "flexGrow",
    "alignItems",
    "justifyContent",
    "gridTemplateColumns",
    "opacity",
  ];
  for (const key of keys) {
    const value = attrPrimitive(element.attrs[key]);
    if (value === undefined) continue;
    applyMapValue(style, key, value, ctx, "sx");
  }
  if (boolAttr(element, "fullWidth")) style.fullWidth = true;
  if (boolAttr(element, "hidden")) style.hidden = true;
  const border = attrPrimitive(element.attrs.border);
  if (border !== undefined) {
    const parsed = parseBorder(String(border), ctx);
    if (parsed !== undefined) style.border = parsed;
  }
  const shadow = attrPrimitive(element.attrs.boxShadow);
  if (shadow !== undefined) {
    const parsed = parseShadow(String(shadow), ctx);
    if (parsed !== undefined) style.shadow = parsed;
  }
}

function applyClasses(style: BoxStyle, classes: string[], ctx: RenderContext): void {
  for (const token of classes) {
    if (token === "hidden") style.hidden = true;
    else if (token === "flex" || token === "inline-flex") style.dir ??= "row";
    else if (token === "grid" || token === "inline-grid") style.grid = true;
    else if (token === "flex-row" || token === "flex-row-reverse") style.dir = "row";
    else if (token === "flex-col" || token === "flex-col-reverse") style.dir = "column";
    else if (token === "flex-wrap") style.wrap = true;
    else if (token === "items-center") style.align = "center";
    else if (token === "items-start") style.align = "start";
    else if (token === "items-end") style.align = "end";
    else if (token === "items-stretch") style.align = "stretch";
    else if (token === "justify-center") style.justify = "center";
    else if (token === "justify-end") style.justify = "end";
    else if (token === "justify-between") style.justify = "between";
    else if (token === "justify-start") style.justify = "start";
    else if (token === "w-full") style.fullWidth = true;
    else if (token === "h-full") style.height = undefined;
    else if (token === "font-bold") style.fontWeight = 700;
    else if (token === "font-semibold") style.fontWeight = 600;
    else if (token === "font-medium") style.fontWeight = 500;
    else if (token === "font-normal") style.fontWeight = 400;
    else if (token === "font-light") style.fontWeight = 300;
    else if (token === "text-left") style.textAlign = "left";
    else if (token === "text-center") style.textAlign = "center";
    else if (token === "text-right") style.textAlign = "right";
    else if (token === "underline") continue;
    else if (token === "shadow" || token.startsWith("shadow-")) {
      const kind = token.slice("shadow".length).replace(/^-/, "");
      if (kind === "none") style.shadow = null;
      else if (kind === "inner" || kind === "ring") continue;
      else {
        const parsed = parseShadow(kind || "sm", ctx);
        if (parsed !== undefined) style.shadow = parsed;
      }
    } else if (token === "border" || token === "border-solid" || token === "border-dashed") {
      style.border ??= { color: ctx.theme.border, width: 1 };
    } else if (token === "border-none") style.border = null;
    else if (/^border-(?:0|1|2|4|8)$/.test(token)) {
      const width = Number(token.split("-")[1]);
      if (width === 0) style.border = null;
      else style.border = { color: style.border?.color ?? ctx.theme.border, width };
    } else if (token.startsWith("border-")) {
      const color = resolveThemeColor(token.slice("border-".length), ctx);
      if (color && color !== "none") style.border = { color, width: style.border?.width ?? 1 };
    } else if (token === "rounded") style.radius = 4;
    else if (/^rounded-(?:sm|md|lg|xl|2xl|3xl)$/.test(token)) {
      const sizes: Record<string, number> = { sm: 2, md: 6, lg: 8, xl: 12, "2xl": 16, "3xl": 24 };
      style.radius = sizes[token.split("-")[1]] ?? 4;
    } else if (token === "rounded-full") style.radius = 999;
    else if (token === "rounded-none") style.radius = 0;
    else if (/^bg-/.test(token)) {
      const color = resolveThemeColor(token.slice(3), ctx);
      if (color !== undefined) style.fill = color;
    } else if (/^text-/.test(token)) {
      const rest = token.slice(5);
      const sizes: Record<string, number> = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, "2xl": 24, "3xl": 30, "4xl": 36, "5xl": 48 };
      if (sizes[rest] !== undefined) style.fontSize = sizes[rest];
      else {
        const color = resolveThemeColor(rest, ctx);
        if (color && color !== "none") style.color = color;
      }
    } else if (/^opacity-(\d+)$/.test(token)) {
      style.opacity = Number(token.split("-")[1]) / 100;
    } else if (token === "grow" || token === "flex-1" || token === "flex-auto") style.flex = 1;
    else if (token === "flex-none") style.flex = 0;
    else if (/^grid-cols-(\d+)$/.test(token)) style.columns = Number(token.split("-")[2]);
    else if (/^col-span-(\d+)$/.test(token)) continue;
    else if (/^(?:gap|gap-x|gap-y|space-x|space-y|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr)-/.test(token)) {
      const match = token.match(/^(gap|gap-x|gap-y|space-x|space-y|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr)-(\d+(?:\.\d+)?)$/);
      if (!match) continue;
      const key = match[1];
      const value = Number(match[2]) * 4;
      if (key.startsWith("gap") || key.startsWith("space")) {
        style.gap = value;
        if (key === "space-y") style.dir = style.dir ?? "column";
        if (key === "space-x") style.dir = style.dir ?? "row";
      } else if (!key.startsWith("m")) {
        applyPadding(style, key === "p" ? "p" : key, value);
      }
    } else if (/^(w|h)-\d+(?:\.\d+)?$/.test(token)) {
      const value = Number(token.split("-")[1]) * 4;
      if (token.startsWith("w-")) style.width = value;
      else style.height = value;
    } else if (/^w-(\d+)\/(\d+)$/.test(token)) {
      const match = token.match(/^w-(\d+)\/(\d+)$/);
      if (match) {
        style.widthPercent = (Number(match[1]) / Number(match[2])) * 100;
        if (style.widthPercent >= 100) style.fullWidth = true;
      }
    }
  }
}

function applySx(style: BoxStyle, element: JsxElement, ctx: RenderContext): void {
  const sx = attrOf(element, "sx");
  if (!sx || sx.kind !== "raw") return;
  const map = readObjectExpression(sx.text);
  if (!map) return;
  for (const [key, raw] of Object.entries(map)) {
    const value = primitiveRaw(raw);
    if (value === undefined) continue;
    applyMapValue(style, key, value, ctx, "sx");
  }
}

function applyInlineStyle(style: BoxStyle, element: JsxElement, ctx: RenderContext): void {
  const inline = attrOf(element, "style");
  if (!inline || inline.kind !== "raw") return;
  const map = readObjectExpression(inline.text);
  if (!map) return;
  for (const [key, raw] of Object.entries(map)) {
    const value = primitiveRaw(raw);
    if (value === undefined) continue;
    applyMapValue(style, key, value, ctx, "style");
  }
}

export function classListOf(element: JsxElement, ctx: RenderContext): string[] {
  const text = stringAttrText(element, ctx, "className", "class");
  return text ? text.split(/\s+/).filter(Boolean) : [];
}

export function boxStyleOf(element: JsxElement, ctx: RenderContext, base: Partial<BoxStyle> = {}): BoxStyle {
  const style: BoxStyle = {
    ...emptyStyle(),
    ...base,
    pad: base.pad ? [...base.pad] : [0, 0, 0, 0],
    classes: [],
  };
  style.classes = classListOf(element, ctx);
  applyDirectProps(style, element, ctx);
  applyClasses(style, style.classes, ctx);
  applySx(style, element, ctx);
  applyInlineStyle(style, element, ctx);
  if (boolAttr(element, "disabled")) style.opacity = Math.min(style.opacity ?? 1, 0.5);
  if (element.tag === "Stack") {
    const spacing = attrPrimitive(element.attrs.spacing);
    if (spacing !== undefined) {
      const gap = pxNumber(spacing, { spacing: 8 });
      if (gap !== undefined) style.gap ??= gap;
    }
    const direction = directionValue(attrPrimitive(element.attrs.direction));
    if (direction) style.dir ??= direction;
  }
  if (element.tag === "Grid") {
    const container = boolAttr(element, "container");
    if (container) {
      style.grid = true;
      style.dir = "column";
      style.wrap = true;
      const spacing = attrPrimitive(element.attrs.spacing);
      if (spacing !== undefined && typeof spacing !== "boolean" && !String(spacing).startsWith("{")) {
        const gap = pxNumber(spacing, { spacing: 8 });
        if (gap !== undefined) style.gap ??= gap;
      }
      const columns = attrPrimitive(element.attrs.columns);
      if (typeof columns === "number" && columns > 0) style.columns ??= columns;
      else style.columns ??= 12;
    } else {
      style.flex = style.flex ?? 1;
    }
  }
  if (element.tag === "Stack" || element.tag === "Box" || element.tag === "Paper" || element.tag === "Card" || element.tag === "CardContent") {
    if (boolAttr(element, "fullWidth")) style.fullWidth = true;
  }
  return style;
}
