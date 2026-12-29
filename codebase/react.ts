// React/Tabris source adapter for the codebase scanner: finds the exported
// components of TSX/JSX files and draws each as an editable sketch screen from
// its JSX tree - common MUI and daisyUI components, props, text and labels.

import { createNode, type Border, type BoxShadow, type DesignNode } from "../src/model.ts";
import { estimateTextWidth, wrapText } from "../src/export-image.ts";
import { humanize } from "../src/jsonforms.ts";
import type { Messages } from "../src/i18n.ts";
import {
  classifyValue,
  findJsxComponents,
  readObjectExpression,
  readStaticTemplate,
  readStringLiteral,
  type JsxChild,
  type JsxElement,
  type JsxValue,
} from "./jsx.ts";

export type SourceFramework = "mui" | "daisyui" | "base";

export interface ReactScreen {
  id: string;
  name: string;
  module: string;
  kind: "react";
  file: string;
  tree: JsxChild[];
  values: Record<string, JsxValue>;
  framework: SourceFramework;
}

const REACT_FILE = /\.(tsx|jsx)$/i;
const SKIPPED_REACT_FILE = /\.(test|spec|stories|story)\.(tsx|jsx)$/i;
const SPECIAL_REACT_FILE = /(^|\/)_(app|document|error)\.(tsx|jsx)$/i;
const PLAIN_FOLDERS = new Set(["src", "app", "pages", "components", "features", "views", "modules", "ui", "web", "client", "frontend"]);

function titleCase(text: string): string {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_.]+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function folderOf(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

function fileOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function reactModule(file: string): string {
  const parts = folderOf(file).split("/").filter(Boolean);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    if (!PLAIN_FOLDERS.has(part.toLowerCase()) && !part.startsWith("@") && !part.startsWith("(")) return titleCase(part);
  }
  return "Components";
}

function pascalCase(text: string): string {
  return text
    .replace(/[^A-Za-z0-9_$]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
}

export function detectSourceFramework(source: string): SourceFramework {
  if (/from\s+["']@mui\/|from\s+["']@material-ui\/|require\(\s*["']@mui\//.test(source)) return "mui";
  const classes = [...source.matchAll(/className\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*[`'"]([^`'"]*))/g)]
    .map((match) => match[1] ?? match[2] ?? match[3] ?? "")
    .join(" ");
  if (
    /\b(btn|card-body|navbar|hero|drawer|modal-box|alert-\w+|input-bordered|select-bordered|textarea-bordered|tab-active|stats|join-item|checkbox-primary|toggle-primary|radio-primary)\b/.test(
      classes,
    )
  )
    return "daisyui";
  if (/\b(btn|card|badge|alert|tabs|table)\b/.test(classes) && /\b(primary|secondary|base-100|base-200|base-300|neutral|ghost|outline|accent)\b/.test(classes))
    return "daisyui";
  return "base";
}

function defaultValue(entry: string): JsxValue | undefined {
  const equals = findTopLevel(entry, "=");
  if (equals === -1) return undefined;
  const right = entry.slice(equals + 1).trim();
  if (!right) return undefined;
  const value = classifyValue(right);
  return value.kind === "raw" ? undefined : value;
}

function findTopLevel(text: string, needle: string): number {
  let depth = 0;
  let cursor = 0;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '"' || char === "'" || char === "`") {
      const quote = char;
      cursor += 1;
      while (cursor < text.length) {
        if (text[cursor] === "\\") cursor += 2;
        else if (text[cursor] === quote) {
          cursor += 1;
          break;
        } else cursor += 1;
      }
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1);
    if (depth === 0 && text.startsWith(needle, cursor)) return cursor;
    cursor += 1;
  }
  return -1;
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start <= text.length) {
    const index = findTopLevel(text.slice(start), separator);
    if (index === -1) {
      parts.push(text.slice(start));
      break;
    }
    parts.push(text.slice(start, start + index));
    start += index + separator.length;
  }
  return parts;
}

function paramValues(params: string): Record<string, JsxValue> {
  const values: Record<string, JsxValue> = {};
  const brace = params.indexOf("{");
  if (brace === -1) return values;
  let depth = 0;
  let end = -1;
  for (let index = brace; index < params.length; index += 1) {
    const char = params[index];
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  if (end === -1) return values;
  for (const rawEntry of splitTopLevel(params.slice(brace + 1, end), ",")) {
    const entry = rawEntry.trim().replace(/^\.\.\./, "");
    if (!entry) continue;
    const equals = findTopLevel(entry, "=");
    const binding = (equals === -1 ? entry : entry.slice(0, equals)).trim();
    let local = binding;
    const colon = findTopLevel(binding, ":");
    if (colon !== -1) {
      const after = binding.slice(colon + 1).trim();
      if (/^[A-Za-z_$][\w$]*$/.test(after)) local = after;
      else if (/^[A-Za-z_$][\w$]*\s*\??$/.test(binding.slice(0, colon).trim())) local = binding.slice(0, colon).replace(/\?/g, "").trim();
    }
    if (!/^[A-Za-z_$][\w$]*$/.test(local)) continue;
    if (equals === -1) continue;
    const value = defaultValue(entry);
    if (value) values[local] = value;
  }
  return values;
}

function constValues(body: string): Record<string, JsxValue> {
  const values: Record<string, JsxValue> = {};
  for (const match of body.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=([^;\n]+)/g)) {
    const raw = match[2].trim().replace(/\s+as\s+const$/, "");
    if (!raw || (raw.startsWith("(") && raw.includes("=>"))) continue;
    if (raw.includes("=>") || raw.startsWith("function")) continue;
    const value = classifyValue(raw);
    if (value.kind !== "raw" && value.kind !== "ident") values[match[1]] = value;
  }
  return values;
}

function findReactComponents(file: string, source: string, fallbackName: string): Array<{ name: string; tree: JsxChild[]; values: Record<string, JsxValue> }> {
  const found = findJsxComponents(source, fallbackName);
  if (found.length === 0) return [];
  const imported: Record<string, JsxValue> = {};
  for (const match of source.matchAll(/\bimport\s+([A-Za-z_$][\w$]*)\s+from\s*(['"])([^'"]+\.(?:png|jpe?g|gif|svg))\2/gi)) {
    imported[match[1]] = { kind: "string", value: match[3] };
  }
  const exported = found.filter((component) => component.exported);
  const chosen = exported.length > 0 ? exported : found;
  const used = new Map<string, number>();
  return chosen.map((component) => {
    const seen = used.get(component.name) ?? 0;
    used.set(component.name, seen + 1);
    const name = seen === 0 ? component.name : `${component.name}${seen + 1}`;
    return {
      name,
      tree: component.tree,
      values: { ...imported, ...constValues(component.body), ...paramValues(component.params) },
    };
  });
}

/** The React components a TSX/JSX file contributes to the screen list. */
export function findReactScreens(file: string, source: string): ReactScreen[] {
  if (!REACT_FILE.test(file) || SKIPPED_REACT_FILE.test(file) || SPECIAL_REACT_FILE.test(file) || file.endsWith(".d.ts")) return [];
  if (!/<[A-Za-z>]/.test(source)) return [];
  const framework = detectSourceFramework(source);
  const module = reactModule(file);
  const stem = fileOf(file).replace(REACT_FILE, "");
  const fallbackName = stem.toLowerCase() === "index" ? `${module}Page` : pascalCase(stem);
  return findReactComponents(file, source, fallbackName).map((component) => ({
    id: `${file}#${component.name}`,
    name: component.name,
    module,
    kind: "react" as const,
    file,
    tree: component.tree,
    values: component.values,
    framework,
  }));
}

// ------------------------------------------------------------ theme and styles

interface Theme {
  framework: SourceFramework;
  primary: string;
  secondary: string;
  onPrimary: string;
  background: string;
  surface: string;
  subtle: string;
  text: string;
  muted: string;
  border: string;
  error: string;
  warning: string;
  success: string;
  info: string;
  buttonRadius: number;
  cardRadius: number;
  fieldRadius: number;
  buttonHeight: number;
  fieldHeight: number;
  cardShadow: BoxShadow;
}

const THEMES: Record<SourceFramework, Theme> = {
  mui: {
    framework: "mui",
    primary: "#1976D2",
    secondary: "#9C27B0",
    onPrimary: "#FFFFFF",
    background: "#FAFAFA",
    surface: "#FFFFFF",
    subtle: "#F5F5F5",
    text: "#1B1B1A",
    muted: "#666666",
    border: "#C4C4C4",
    error: "#D32F2F",
    warning: "#ED6C02",
    success: "#2E7D32",
    info: "#0288D1",
    buttonRadius: 4,
    cardRadius: 4,
    fieldRadius: 4,
    buttonHeight: 40,
    fieldHeight: 56,
    cardShadow: { x: 0, y: 2, blur: 8, spread: 0, color: "#0000001F" },
  },
  daisyui: {
    framework: "daisyui",
    primary: "#570DF8",
    secondary: "#F000B8",
    onPrimary: "#FFFFFF",
    background: "#F2F2F2",
    surface: "#FFFFFF",
    subtle: "#E5E6E6",
    text: "#1F2937",
    muted: "#6B7280",
    border: "#D5D5D5",
    error: "#EF4444",
    warning: "#F59E0B",
    success: "#10B981",
    info: "#0EA5E9",
    buttonRadius: 8,
    cardRadius: 16,
    fieldRadius: 8,
    buttonHeight: 40,
    fieldHeight: 48,
    cardShadow: { x: 0, y: 4, blur: 12, spread: 0, color: "#0000001A" },
  },
  base: {
    framework: "base",
    primary: "#2563EB",
    secondary: "#7C3AED",
    onPrimary: "#FFFFFF",
    background: "#F8FAFC",
    surface: "#FFFFFF",
    subtle: "#EEF2F6",
    text: "#0F172A",
    muted: "#64748B",
    border: "#CBD5E1",
    error: "#DC2626",
    warning: "#D97706",
    success: "#16A34A",
    info: "#0284C7",
    buttonRadius: 8,
    cardRadius: 10,
    fieldRadius: 8,
    buttonHeight: 40,
    fieldHeight: 48,
    cardShadow: { x: 0, y: 2, blur: 8, spread: 0, color: "#00000014" },
  },
};

interface BoxStyle {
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

function emptyStyle(): BoxStyle {
  return { wrap: false, grid: false, pad: [0, 0, 0, 0], fullWidth: false, hidden: false, classes: [] };
}

interface RenderContext {
  messages: Messages;
  values: Record<string, JsxValue>;
  theme: Theme;
  framework: SourceFramework;
  color?: string;
  fontSize?: number;
  fontWeight?: number;
  align?: "left" | "center" | "right";
  inTableHead: boolean;
  tabsValue?: string;
  tabCount?: { seen: number };
  imageResolver?: (source: string) => string | null;
  screenWidth: number;
  depth: number;
}

function copyContext(ctx: RenderContext, changes: Partial<RenderContext>): RenderContext {
  return { ...ctx, ...changes };
}

export function valueToString(value: JsxValue | undefined, ctx: RenderContext, fallbackIdent = true): string | undefined {
  if (!value) return undefined;
  switch (value.kind) {
    case "string":
      return value.value;
    case "number":
      return String(value.value);
    case "boolean":
      return value.value ? "true" : undefined;
    case "message":
      return messageText(value.key, value.defaultMessage, ctx);
    case "ident": {
      const resolved = ctx.values[value.name];
      if (resolved) {
        const text = valueToString(resolved, ctx, fallbackIdent);
        if (text !== undefined) return text;
      }
      if (!fallbackIdent || RESERVED_TEXT.has(value.name)) return undefined;
      return humanize(value.name);
    }
    case "jsx":
      return elementText(value.node, ctx);
    case "raw":
      return undefined;
  }
}

const RESERVED_TEXT = new Set([
  "children",
  "props",
  "state",
  "rest",
  "items",
  "data",
  "index",
  "key",
  "id",
  "ref",
  "event",
  "e",
  "loading",
  "error",
  "isLoading",
  "isOpen",
  "open",
  "closed",
  "disabled",
  "hidden",
  "visible",
  "value",
  "onClick",
  "onChange",
  "className",
  "style",
]);

function messageText(key: string, fallback: string | undefined, ctx: RenderContext): string {
  if (ctx.messages[key] !== undefined) return ctx.messages[key];
  if (fallback !== undefined) return fallback;
  const tail = key.split(/[./:]/).pop() ?? key;
  return humanize(tail);
}

function attrOf(element: JsxElement, ...names: string[]): JsxValue | undefined {
  for (const name of names) if (element.attrs[name] !== undefined) return element.attrs[name];
  return undefined;
}

function stringAttr(element: JsxElement, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = element.attrs[name];
    if (!value) continue;
    if (value.kind === "string") return value.value;
    if (value.kind === "number") return String(value.value);
    if (value.kind === "message") return undefined;
    if (value.kind === "ident") return undefined;
    if (value.kind === "raw") return undefined;
  }
  return undefined;
}

function stringAttrText(element: JsxElement, ctx: RenderContext, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = element.attrs[name];
    if (!value) continue;
    const text = valueToString(value, ctx, false);
    if (text !== undefined) return text;
  }
  return undefined;
}

function boolAttr(element: JsxElement, name: string): boolean {
  const value = element.attrs[name];
  if (!value) return false;
  if (value.kind === "boolean") return value.value;
  if (value.kind === "string") return value.value !== "false" && value.value !== "";
  if (value.kind === "number") return value.value !== 0;
  if (value.kind === "raw") return value.text.trim() !== "false" && value.text.trim() !== "0";
  return false;
}

function primitiveRaw(raw: string): string | number | boolean | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  const string = readStringLiteral(text);
  if (string !== null) return string;
  const template = readStaticTemplate(text);
  if (template !== null) return template;
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return Number(text);
  if (text === "true") return true;
  if (text === "false") return false;
  if (/^[A-Za-z_$][\w$]*$/.test(text)) return text;
  return undefined;
}

function attrPrimitive(value: JsxValue | undefined): string | number | boolean | undefined {
  if (!value) return undefined;
  if (value.kind === "string" || value.kind === "number" || value.kind === "boolean") return value.value;
  if (value.kind === "raw") return primitiveRaw(value.text);
  return undefined;
}

const NAMED_COLORS: Record<string, string> = {
  white: "#FFFFFF",
  black: "#000000",
  transparent: "none",
  red: "#EF4444",
  green: "#22C55E",
  blue: "#3B82F6",
  yellow: "#EAB308",
  orange: "#F97316",
  purple: "#A855F7",
  pink: "#EC4899",
  gray: "#6B7280",
  grey: "#6B7280",
  slate: "#64748B",
  indigo: "#6366F1",
  teal: "#14B8A6",
  cyan: "#06B6D4",
  amber: "#F59E0B",
  lime: "#84CC16",
};

const GRAY_COLORS: Record<string, string> = {
  "50": "#F9FAFB",
  "100": "#F3F4F6",
  "200": "#E5E7EB",
  "300": "#D1D5DB",
  "400": "#9CA3AF",
  "500": "#6B7280",
  "600": "#4B5563",
  "700": "#374151",
  "800": "#1F2937",
  "900": "#111827",
};

export function resolveThemeColor(token: string | undefined, ctx: RenderContext): string | undefined {
  if (!token) return undefined;
  const raw = token.trim().replace(/^["']|["']$/g, "");
  if (!raw) return undefined;
  if (raw.startsWith("#") || raw.startsWith("rgb(") || raw.startsWith("rgba(") || raw.startsWith("hsl(") || raw.startsWith("hsla(")) return raw;
  if (raw === "inherit" || raw === "currentColor") return ctx.color ?? ctx.theme.text;
  if (raw === "transparent") return "none";
  const theme = ctx.theme;
  const map: Record<string, string> = {
    primary: theme.primary,
    "primary.main": theme.primary,
    "primary.contrastText": theme.onPrimary,
    secondary: theme.secondary,
    "secondary.main": theme.secondary,
    error: theme.error,
    danger: theme.error,
    "error.main": theme.error,
    warning: theme.warning,
    "warning.main": theme.warning,
    success: theme.success,
    "success.main": theme.success,
    info: theme.info,
    "info.main": theme.info,
    neutral: theme.text,
    "text.primary": theme.text,
    "text.secondary": theme.muted,
    "text.disabled": theme.border,
    "background.paper": theme.surface,
    "background.default": theme.background,
    divider: theme.border,
    base: theme.surface,
    "base-100": theme.surface,
    "base-200": theme.subtle,
    "base-300": theme.border,
    "base-content": theme.text,
    accent: theme.secondary,
    "accent-content": theme.onPrimary,
    "primary-content": theme.onPrimary,
    "secondary-content": theme.onPrimary,
    "neutral-content": theme.onPrimary,
    "error-content": theme.onPrimary,
  };
  if (map[raw]) return map[raw];
  if (NAMED_COLORS[raw.toLowerCase()]) {
    const named = NAMED_COLORS[raw.toLowerCase()];
    return named === "none" ? "none" : named;
  }
  const gray = raw.match(/^gray-(\d+)$/);
  if (gray) return GRAY_COLORS[gray[1]] ?? theme.muted;
  return undefined;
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

function textAlignValue(value: string | number | boolean | undefined): BoxStyle["textAlign"] {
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

function classListOf(element: JsxElement, ctx: RenderContext): string[] {
  const text = stringAttrText(element, ctx, "className", "class");
  return text ? text.split(/\s+/).filter(Boolean) : [];
}

function boxStyleOf(element: JsxElement, ctx: RenderContext, base: Partial<BoxStyle> = {}): BoxStyle {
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

// ------------------------------------------------------------ text and icons

const BR = "\u0001";

function normalizeText(raw: string): string {
  const chunks = raw.split(BR).map((chunk) => chunk.replace(/\s+/g, " ").trim());
  return chunks.filter(Boolean).join("\n");
}

function cleanInline(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function textParts(children: JsxChild[], ctx: RenderContext): string {
  let out = "";
  for (const child of children) {
    if (child.kind === "text") out += child.value;
    else if (child.kind === "expr") {
      if (child.value.kind === "jsx") out += textParts(child.value.node.children, ctx);
      else {
        const text = valueToString(child.value, ctx, true);
        if (text !== undefined) out += text;
      }
    } else if (child.tag === "br") out += BR;
    else if (child.tag === "FormattedMessage") out += formattedMessageText(child, ctx);
    else if (iconNameFor(child)) continue;
    else out += textParts(child.children, ctx);
  }
  return out;
}

function formattedMessageText(element: JsxElement, ctx: RenderContext): string {
  const id = stringAttr(element, "id");
  const fallback = stringAttr(element, "defaultMessage");
  if (id) return messageText(id, fallback, ctx);
  if (fallback) return fallback;
  return normalizeText(textParts(element.children, ctx));
}

function elementText(element: JsxElement, ctx: RenderContext): string {
  if (element.tag === "FormattedMessage") return formattedMessageText(element, ctx);
  if (element.tag === "br") return "\n";
  if (iconNameFor(element)) return "";
  return normalizeText(textParts(element.children, ctx));
}

const RESERVED_COMPONENT_TAGS = new Set([
  "List",
  "Menu",
  "Link",
  "Image",
  "Avatar",
  "Alert",
  "Chip",
  "Tab",
  "Tabs",
  "Card",
  "Paper",
  "Button",
  "IconButton",
  "Fab",
  "Switch",
  "Checkbox",
  "Radio",
  "Slider",
  "Dialog",
  "Drawer",
  "AppBar",
  "Toolbar",
  "Badge",
  "Divider",
  "Skeleton",
  "TextField",
  "Select",
  "MenuItem",
  "ListItem",
  "ListItemText",
  "ListItemIcon",
  "ListItemAvatar",
  "FormControl",
  "FormControlLabel",
  "FormLabel",
  "InputLabel",
  "Grid",
  "Stack",
  "Box",
  "Container",
  "Table",
  "TableRow",
  "TableCell",
  "TableHead",
  "TableBody",
  "TableContainer",
  "Accordion",
  "AccordionSummary",
  "AccordionDetails",
  "CardHeader",
  "CardContent",
  "CardActions",
  "CardMedia",
  "LinearProgress",
  "CircularProgress",
  "Snackbar",
  "Tooltip",
  "Breadcrumbs",
  "BottomNavigation",
  "Stepper",
  "DialogTitle",
  "DialogContent",
  "DialogActions",
  "DialogContentText",
  "Typography",
  "AlertTitle",
  "Autocomplete",
  "NativeSelect",
  "OutlinedInput",
  "FilledInput",
  "Input",
  "InputBase",
  "TextareaAutosize",
  "FormattedMessage",
  "FormHelperText",
  "ListSubheader",
]);

const KNOWN_ICONS = new Set([
  "Search",
  "Menu",
  "Close",
  "Add",
  "Remove",
  "Edit",
  "Delete",
  "Save",
  "Settings",
  "Home",
  "Person",
  "AccountCircle",
  "ShoppingCart",
  "Favorite",
  "Star",
  "Check",
  "CheckCircle",
  "Error",
  "Warning",
  "Info",
  "ArrowBack",
  "ArrowForward",
  "ArrowDropDown",
  "ArrowDropUp",
  "ExpandMore",
  "ExpandLess",
  "MoreVert",
  "MoreHoriz",
  "Email",
  "Phone",
  "Lock",
  "Visibility",
  "VisibilityOff",
  "CalendarToday",
  "Image",
  "Notifications",
  "Dashboard",
  "List",
  "GridView",
  "FilterList",
  "Download",
  "Upload",
  "Share",
  "Refresh",
  "PlayArrow",
  "Pause",
  "Done",
  "Clear",
  "LocationOn",
  "Map",
  "Folder",
  "Description",
  "Build",
  "Logout",
  "Login",
  "Help",
  "Language",
  "DarkMode",
  "LightMode",
  "KeyboardArrowRight",
  "KeyboardArrowLeft",
  "KeyboardArrowDown",
  "KeyboardArrowUp",
  "ChevronRight",
  "ChevronLeft",
  "Send",
  "Print",
  "StarBorder",
  "FavoriteBorder",
  "DeleteOutline",
  "EditOutlined",
  "SearchOutlined",
  "AddCircle",
  "RemoveCircle",
  "Cancel",
  "Face",
  "Business",
  "School",
  "Work",
  "Event",
  "Schedule",
  "AccessTime",
  "AttachMoney",
  "CreditCard",
  "Receipt",
  "LocalShipping",
  "Inventory",
  "Category",
  "Label",
  "Tag",
  "Flag",
  "Bookmark",
  "Comment",
  "Chat",
  "Call",
  "VideoCall",
  "Mic",
  "AttachFile",
]);

function iconNameFor(element: JsxElement): string | null {
  const tag = element.tag;
  if (!/^[A-Z]/.test(tag)) return null;
  const stripped = tag.replace(/(Outlined|Rounded|Sharp|TwoTone)$/, "");
  if (KNOWN_ICONS.has(stripped) && !RESERVED_COMPONENT_TAGS.has(stripped)) return stripped;
  if (stripped.endsWith("Icon") && stripped.length > 4) {
    const base = stripped.slice(0, -4);
    if (/^[A-Z]/.test(base)) return base;
  }
  if (tag === "$" || tag === "SvgIcon") return null;
  return null;
}

function iconNode(name: string, iconName: string, size: number, color: string, x = 0, y = 0): DesignNode {
  return createNode("icon", {
    name,
    x,
    y,
    w: size,
    h: size,
    icon: { library: "mui", name: iconName, variant: "filled" },
    textColor: color,
  });
}

function textHeightOf(value: string, width: number, fontSize: number, fontWeight: number): number {
  const lines = wrapText(value, Math.max(1, width), fontSize, fontWeight);
  return Math.max(Math.ceil(fontSize * 1.3), lines.length * Math.ceil(fontSize * 1.3));
}

function textWidthOf(value: string, fontSize: number, fontWeight: number): number {
  const lines = value.split("\n");
  return Math.ceil(Math.max(0, ...lines.map((line) => estimateTextWidth(line, fontSize, fontWeight)))) + 2;
}

function lineHeight(fontSize: number): number {
  return Math.ceil(fontSize * 1.3);
}

function makeText(
  value: string,
  width: number,
  fontSize: number,
  fontWeight: number,
  color: string,
  align: "left" | "center" | "right",
  name?: string,
): DesignNode {
  const w = Math.max(1, Math.round(width));
  return createNode("text", {
    name: (name ?? value).slice(0, 48) || "Text",
    text: value,
    x: 0,
    y: 0,
    w,
    h: Math.max(lineHeight(fontSize), textHeightOf(value, w, fontSize, fontWeight)),
    fill: "none",
    radius: 0,
    fontSize: Math.round(fontSize),
    fontWeight,
    textColor: color,
    align,
  });
}

const HTML_TEXT: Record<string, [number, number]> = {
  h1: [32, 700],
  h2: [28, 700],
  h3: [24, 600],
  h4: [20, 600],
  h5: [18, 600],
  h6: [16, 600],
  p: [16, 400],
  span: [16, 400],
  label: [14, 500],
  strong: [16, 700],
  b: [16, 700],
  em: [16, 400],
  i: [16, 400],
  small: [12, 400],
  code: [13, 400],
  pre: [13, 400],
  a: [16, 500],
  legend: [16, 600],
  summary: [16, 600],
  dt: [14, 600],
  dd: [14, 400],
  figcaption: [13, 400],
  time: [13, 400],
  mark: [16, 400],
  blockquote: [16, 400],
  q: [16, 400],
  abbr: [16, 400],
  cite: [16, 400],
  kbd: [13, 400],
  samp: [13, 400],
  sub: [12, 400],
  sup: [12, 400],
  caption: [13, 400],
};

const MUI_VARIANTS: Record<string, [number, number]> = {
  h1: [34, 700],
  h2: [30, 700],
  h3: [26, 600],
  h4: [22, 600],
  h5: [18, 600],
  h6: [16, 600],
  subtitle1: [16, 500],
  subtitle2: [14, 600],
  body1: [16, 400],
  body2: [14, 400],
  caption: [12, 400],
  overline: [12, 600],
  button: [14, 600],
  inherit: [16, 400],
};

function isTextTag(tag: string): boolean {
  return (
    tag === "Typography" ||
    tag === "FormattedMessage" ||
    tag === "Link" ||
    tag === "DialogContentText" ||
    tag === "FormLabel" ||
    tag === "InputLabel" ||
    tag === "FormHelperText" ||
    tag === "ListSubheader" ||
    tag in HTML_TEXT
  );
}

interface TextInfo {
  value: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  align: "left" | "center" | "right";
  style: BoxStyle;
  uppercase: boolean;
}

function textInfoFor(element: JsxElement, ctx: RenderContext): TextInfo | null {
  const tag = element.tag;
  if (!isTextTag(tag)) return null;
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  let value: string;
  let fontSize = ctx.fontSize ?? 16;
  let fontWeight = ctx.fontWeight ?? 400;
  let color = ctx.color ?? ctx.theme.text;
  let align: "left" | "center" | "right" = ctx.align ?? "left";
  let uppercase = false;
  if (tag === "Typography") {
    const variant = stringAttr(element, "variant") ?? "body1";
    const [size, weight] = MUI_VARIANTS[variant] ?? MUI_VARIANTS.body1;
    fontSize = size;
    fontWeight = weight;
    uppercase = variant === "overline";
    value = elementText(element, ctx);
  } else if (tag === "FormattedMessage") {
    value = formattedMessageText(element, ctx);
  } else if (tag === "DialogContentText") {
    value = elementText(element, ctx);
    fontSize = 14;
    fontWeight = 400;
    color = ctx.theme.muted;
  } else if (tag === "Link") {
    value = elementText(element, ctx);
    fontSize = 16;
    fontWeight = 500;
    color = ctx.theme.primary;
  } else if (tag === "FormLabel" || tag === "InputLabel") {
    value = elementText(element, ctx);
    fontSize = 14;
    fontWeight = 500;
    color = ctx.theme.text;
  } else if (tag === "FormHelperText") {
    value = elementText(element, ctx);
    fontSize = 12;
    fontWeight = 400;
    color = ctx.theme.muted;
  } else if (tag === "ListSubheader") {
    value = elementText(element, ctx);
    fontSize = 12;
    fontWeight = 600;
    color = ctx.theme.muted;
  } else {
    const [size, weight] = HTML_TEXT[tag] ?? [16, 400];
    fontSize = size;
    fontWeight = weight;
    value = elementText(element, ctx);
    if (tag === "a") color = ctx.theme.primary;
    if (tag === "code" || tag === "kbd" || tag === "samp") color = ctx.theme.muted;
  }
  if (!value.trim()) return null;
  if (style.color !== undefined) color = style.color;
  if (style.fontSize !== undefined) fontSize = style.fontSize;
  if (style.fontWeight !== undefined) fontWeight = style.fontWeight;
  if (style.textAlign !== undefined) align = style.textAlign;
  const alignAttr = textAlignValue(stringAttr(element, "align"));
  if (alignAttr) align = alignAttr;
  const colorAttr = stringAttr(element, "color");
  if (colorAttr) {
    const resolved = resolveThemeColor(colorAttr, ctx);
    if (resolved && resolved !== "none") color = resolved;
  }
  if (uppercase) value = value.toUpperCase();
  return { value, fontSize, fontWeight, color, align, style, uppercase };
}

function renderTextElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const info = textInfoFor(element, ctx);
  if (!info) return null;
  const node = makeText(info.value, width, info.fontSize, info.fontWeight, info.color, info.align);
  if (info.style.opacity !== undefined) node.opacity = info.style.opacity;
  return node;
}

// ------------------------------------------------------------ controls and small parts

function elementIconName(element: JsxElement): string | null {
  const direct = iconNameFor(element);
  if (direct) return direct;
  if (element.tag === "Icon" || element.tag === "SvgIcon") {
    for (const child of element.children)
      if (child.kind === "element") {
        const name = iconNameFor(child);
        if (name) return name;
      }
  }
  return null;
}

function attrIconName(element: JsxElement, ...names: string[]): string | null {
  for (const name of names) {
    const value = element.attrs[name];
    if (value?.kind === "jsx") {
      const found = elementIconName(value.node);
      if (found) return found;
    }
  }
  return null;
}

function classColorIntent(style: BoxStyle, ctx: RenderContext): string | undefined {
  for (const token of style.classes) {
    const match = token.match(/^(?:btn|alert|badge|bg|text|border)-(primary|secondary|accent|neutral|info|success|warning|error|danger)$/);
    if (match) return resolveThemeColor(match[1], ctx);
    if (token === "btn-ghost") return undefined;
  }
  return undefined;
}

function hasButtonClass(style: BoxStyle): boolean {
  return style.classes.includes("btn") || style.classes.some((token) => token.startsWith("btn-"));
}

interface ButtonInfo {
  kind: "button" | "icon" | "fab";
  label: string;
  icon: string | null;
  variant: "contained" | "outlined" | "text";
  fill: string;
  border: Border | null;
  textColor: string;
  radius: number;
  height: number;
  fontSize: number;
  fontWeight: number;
  fullWidth: boolean;
  width: number;
  paddingX: number;
  style: BoxStyle;
  component: string;
}

function buttonMetrics(element: JsxElement, ctx: RenderContext): ButtonInfo {
  const tag = element.tag;
  const kind: ButtonInfo["kind"] = tag === "IconButton" ? "icon" : tag === "Fab" ? "fab" : "button";
  const style = boxStyleOf(element, ctx, { dir: "row", gap: 0, align: "center", justify: "center" });
  const label = elementText(element, ctx).trim() || (element.tag === "input" ? (stringAttrText(element, ctx, "value") ?? "") : "");
  const visibleLabel = kind === "icon" ? "" : label;
  const icon = attrIconName(element, "startIcon", "endIcon") ?? firstChildIcon(element);
  const classes = new Set(style.classes);
  const colorAttr = stringAttr(element, "color");
  const classAccent = classColorIntent(style, ctx);
  const daisyDefault = ctx.framework === "daisyui" && classes.has("btn");
  const colorIntent =
    Boolean(colorAttr) ||
    Boolean(classAccent) ||
    [...classes].some((token) => /^btn-(primary|secondary|accent|neutral|error|warning|success|info)$/.test(token));
  const accent = resolveThemeColor(colorAttr, ctx) ?? classAccent ?? ctx.theme.primary;
  let variant: ButtonInfo["variant"];
  const variantAttr = stringAttr(element, "variant");
  if (classes.has("btn-ghost") || classes.has("btn-link")) variant = "text";
  else if ([...classes].some((token) => token === "btn-outline" || token.startsWith("btn-outline-"))) variant = "outlined";
  else if (variantAttr === "contained" || variantAttr === "outlined" || variantAttr === "text") variant = variantAttr;
  else if (kind === "icon") variant = "text";
  else if (classes.has("btn")) variant = "contained";
  else if (ctx.framework === "mui") variant = "text";
  else variant = "contained";

  const sizeAttr = stringAttr(element, "size");
  let height = style.height ?? ctx.theme.buttonHeight;
  if (kind === "icon") height = style.height ?? (sizeAttr === "small" ? 32 : sizeAttr === "large" ? 48 : 40);
  else if (kind === "fab") height = style.height ?? 48;
  else if (classes.has("btn-sm") || sizeAttr === "small") height = style.height ?? 32;
  else if (classes.has("btn-lg") || sizeAttr === "large") height = style.height ?? 48;

  let fill = style.fill;
  let border = style.border;
  let textColor: string;
  if (variant === "contained") {
    const neutral = daisyDefault && !colorIntent;
    fill ??= neutral ? ctx.theme.subtle : accent;
    border = border !== undefined ? border : neutral ? { color: ctx.theme.border, width: 1 } : null;
    textColor = neutral ? ctx.theme.text : ctx.theme.onPrimary;
  } else if (variant === "outlined") {
    fill ??= ctx.theme.surface;
    border = border !== undefined ? border : { color: accent, width: 1 };
    textColor = accent;
  } else {
    fill ??= "none";
    border = border !== undefined ? border : null;
    textColor = kind === "icon" && !colorIntent ? (ctx.color ?? ctx.theme.text) : accent;
  }
  if (style.color !== undefined && style.color !== accent) textColor = style.color;
  if (style.color !== undefined && colorIntent && style.color === accent) {
    // Semantic color prop is not an explicit text color.
    textColor = variant === "contained" ? (daisyDefault && !colorIntent ? ctx.theme.text : ctx.theme.onPrimary) : accent;
  }
  if (style.color !== undefined && !colorAttr && !classAccent) textColor = style.color;
  if (boolAttr(element, "selected")) {
    const tint = style.fill ?? ctx.theme.subtle;
    fill = backgroundTint(ctx.theme.primary, 0.12);
    border = style.border !== undefined ? style.border : { color: ctx.theme.primary, width: 1 };
    textColor = style.color ?? ctx.theme.primary;
    void tint;
  }
  if (boolAttr(element, "disabled")) textColor = style.color ?? textColor;
  const radius = style.radius ?? (kind === "fab" ? 999 : kind === "icon" ? 999 : ctx.theme.buttonRadius);
  const fontSize = style.fontSize ?? (kind === "icon" ? 14 : 14);
  const fontWeight = style.fontWeight ?? 600;
  const paddingX = style.pad[3] > 0 ? style.pad[3] : sizeAttr === "small" || classes.has("btn-sm") ? 12 : 16;
  const labelWidth = visibleLabel ? textWidthOf(visibleLabel, fontSize, fontWeight) : 0;
  const iconSize = kind === "icon" ? Math.min(24, height - 16) : 18;
  const natural =
    kind === "icon" || kind === "fab"
      ? height
      : Math.max(classes.has("btn") ? 48 : 0, labelWidth + paddingX * 2 + (icon && visibleLabel ? iconSize + 6 : 0), visibleLabel ? 64 : 0);
  const fullWidth = style.fullWidth;
  const width = fullWidth ? Number.POSITIVE_INFINITY : Math.min(natural || 24, ctx.screenWidth);
  return {
    kind,
    label: visibleLabel,
    icon,
    variant,
    fill,
    border,
    textColor,
    radius: Number.isFinite(radius) ? radius : ctx.theme.buttonRadius,
    height,
    fontSize,
    fontWeight,
    fullWidth,
    width,
    paddingX,
    style,
    component: "button",
  };
}

function firstChildIcon(element: JsxElement): string | null {
  for (const child of element.children) {
    if (child.kind !== "element") continue;
    const name = elementIconName(child);
    if (name) return name;
  }
  return null;
}

function backgroundTint(color: string, amount: number): string {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (!hex) return color;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex[1].slice(offset, offset + 2), 16));
  const blended = channels.map((channel) => Math.round(channel + (255 - channel) * (1 - amount)));
  return `#${blended
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

function renderButton(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const info = buttonMetrics(element, ctx);
  const w = Math.max(1, Math.round(info.fullWidth ? width : Math.min(width, info.width)));
  const h = Math.max(1, Math.round(info.height));
  const children: DesignNode[] = [];
  const iconSize = info.kind === "icon" ? Math.min(24, h - 16) : 18;
  const labelHeight = info.label
    ? textHeightOf(info.label, Math.max(10, w - info.paddingX * 2 - (info.icon ? iconSize + 6 : 0)), info.fontSize, info.fontWeight)
    : 0;
  if (info.label) {
    const left = info.icon ? info.paddingX + iconSize + 6 : info.paddingX;
    const labelWidth = Math.max(10, w - left - info.paddingX);
    const textNode = makeText(info.label, labelWidth, info.fontSize, info.fontWeight, info.textColor, info.icon ? "left" : "center");
    textNode.x = Math.round(left);
    textNode.y = Math.round((h - labelHeight) / 2);
    children.push(textNode);
  }
  if (info.icon && (info.kind !== "icon" || !info.label)) {
    const x = info.kind === "icon" ? Math.round((w - iconSize) / 2) : info.label ? info.paddingX : Math.round((w - iconSize) / 2);
    const y = Math.round((h - iconSize) / 2);
    children.push(iconNode(humanize(info.icon), info.icon, iconSize, info.textColor, x, y));
  }
  const name =
    info.label || stringAttrText(element, ctx, "aria-label", "title") || (info.icon ? humanize(info.icon) : info.kind === "icon" ? "Icon button" : "Button");
  const node = createNode("frame", {
    name,
    x: 0,
    y: 0,
    w,
    h,
    fill: info.fill,
    radius: info.radius,
    border: info.border,
    component: info.component,
    children,
  });
  if (info.style.opacity !== undefined) node.opacity = info.style.opacity;
  if (info.style.shadow !== undefined && info.style.shadow !== null) node.shadow = info.style.shadow;
  return node;
}

// ------------------------------------------------------------ fields

type FieldKind = "input" | "textarea" | "select";

const FIELD_TAGS = new Set([
  "TextField",
  "OutlinedInput",
  "FilledInput",
  "Input",
  "InputBase",
  "TextareaAutosize",
  "Select",
  "NativeSelect",
  "Autocomplete",
  "input",
  "textarea",
  "select",
  "InputLabel",
  "FormHelperText",
  "FormLabel",
]);

function fieldKindOf(element: JsxElement): FieldKind | null {
  const tag = element.tag;
  const classes = stringAttr(element, "className", "class")?.split(/\s+/).filter(Boolean) ?? [];
  const type = stringAttr(element, "type");
  if (primaryIsCheckbox(element, type, classes)) return null;
  if (tag === "textarea" || tag === "TextareaAutosize" || classes.includes("textarea") || boolAttr(element, "multiline")) return "textarea";
  if (tag === "select" || tag === "Select" || tag === "NativeSelect" || tag === "Autocomplete" || classes.includes("select") || boolAttr(element, "select"))
    return "select";
  if (tag === "input" && type === "range") return null;
  if (FIELD_TAGS.has(tag) || classes.includes("input")) {
    if (tag === "InputLabel" || tag === "FormHelperText" || tag === "FormLabel") return null;
    return "input";
  }
  return null;
}

function primaryIsCheckbox(element: JsxElement, type: string | undefined, classes: string[]): boolean {
  if (type === "checkbox" || type === "radio") return element.tag === "input";
  if (element.tag === "input" && (classes.includes("checkbox") || classes.includes("toggle") || classes.includes("radio") || classes.includes("range")))
    return true;
  return false;
}

function selectOptionText(element: JsxElement, ctx: RenderContext): string | undefined {
  const wanted = stringAttrText(element, ctx, "value", "defaultValue");
  const options: Array<{ value?: string; text: string }> = [];
  for (const child of element.children) {
    if (child.kind !== "element") continue;
    if (!/^(?:MenuItem|option|Option)$/.test(child.tag)) continue;
    const text = elementText(child, ctx).trim();
    if (!text) continue;
    options.push({ value: stringAttr(child, "value"), text });
  }
  if (options.length === 0) return undefined;
  if (wanted) {
    const match = options.find((option) => option.value === wanted || option.text === wanted);
    if (match) return match.text;
  }
  return options[0].text;
}

function renderField(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const kind = fieldKindOf(element);
  if (kind === null) return null;
  const label = stringAttrText(element, ctx, "label", "aria-label", "ariaLabel");
  const placeholder = stringAttrText(element, ctx, "placeholder");
  const helper = stringAttrText(element, ctx, "helperText");
  let value = stringAttrText(element, ctx, "value", "defaultValue");
  if (value === undefined && kind === "select") value = (selectOptionText(element, ctx) ?? elementText(element, ctx)) || undefined;
  if (value === undefined && kind === "textarea") value = elementText(element, ctx) || undefined;
  const tag = element.tag;
  const classes = stringAttr(element, "className", "class")?.split(/\s+/).filter(Boolean) ?? [];
  const variant = stringAttr(element, "variant") ?? (ctx.framework === "mui" ? "outlined" : "outlined");
  const error = boolAttr(element, "error");
  const rowsAttr = attrPrimitive(element.attrs.rows);
  const multiline = kind === "textarea";
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  let fieldHeight = style.height ?? ctx.theme.fieldHeight;
  if (tag === "input" || classes.includes("input")) fieldHeight = style.height ?? (ctx.framework === "daisyui" ? 48 : ctx.theme.fieldHeight);
  if (variant === "standard") fieldHeight = style.height ?? 40;
  if (multiline) fieldHeight = style.height ?? (typeof rowsAttr === "number" ? Math.max(80, rowsAttr * 22 + 24) : 96);
  fieldHeight = Math.max(32, Math.round(fieldHeight));
  const w = Math.max(1, Math.round(width));
  const errorColor = error ? ctx.theme.error : undefined;
  const border = style.border !== undefined ? style.border : { color: errorColor ?? ctx.theme.border, width: 1 };
  const fill = style.fill ?? ctx.theme.surface;
  const radius = style.radius ?? ctx.theme.fieldRadius;
  const glyphSize = 24;
  const contentWidth = w - 24 - (kind === "select" ? glyphSize + 4 : 0);
  const children: DesignNode[] = [];
  const type = stringAttr(element, "type");
  let shownValue = value;
  if (shownValue !== undefined && type === "password") shownValue = "•".repeat(Math.min(12, shownValue.length));
  const hasValue = shownValue !== undefined && shownValue !== "";
  const labelColor = errorColor ?? ctx.theme.muted;
  const adjustTextWidth = Math.max(10, contentWidth);
  if (hasValue) {
    if (label) {
      const labelNode = makeText(label, adjustTextWidth, 12, 400, labelColor, "left");
      labelNode.x = 12;
      labelNode.y = 8;
      children.push(labelNode);
      const valueNode = makeText(shownValue!, adjustTextWidth, 16, 400, style.color ?? ctx.theme.text, "left");
      valueNode.x = 12;
      valueNode.y = 27;
      children.push(valueNode);
    } else {
      const valueNode = makeText(shownValue!, adjustTextWidth, 16, 400, style.color ?? ctx.theme.text, "left");
      valueNode.x = 12;
      valueNode.y = Math.round((fieldHeight - valueNode.h) / 2);
      children.push(valueNode);
    }
  } else if (label && placeholder) {
    const labelNode = makeText(label, adjustTextWidth, 12, 400, labelColor, "left");
    labelNode.x = 12;
    labelNode.y = 8;
    children.push(labelNode);
    const placeholderNode = makeText(placeholder, adjustTextWidth, 16, 400, ctx.theme.muted, "left");
    placeholderNode.x = 12;
    placeholderNode.y = 27;
    children.push(placeholderNode);
  } else if (label) {
    const centered = multiline ? 14 : Math.round((fieldHeight - lineHeight(16)) / 2);
    const labelNode = makeText(label, adjustTextWidth, 16, 400, variant === "outlined" ? ctx.theme.muted : (style.color ?? ctx.theme.text), "left");
    labelNode.x = 12;
    labelNode.y = centered;
    children.push(labelNode);
  } else if (placeholder) {
    const placeholderNode = makeText(placeholder, adjustTextWidth, 16, 400, ctx.theme.muted, "left");
    placeholderNode.x = 12;
    placeholderNode.y = multiline ? 14 : Math.round((fieldHeight - lineHeight(16)) / 2);
    children.push(placeholderNode);
  } else if (kind === "select") {
    const emptyNode = makeText(placeholder ?? label ?? "Select", adjustTextWidth, 16, 400, ctx.theme.muted, "left");
    emptyNode.x = 12;
    emptyNode.y = Math.round((fieldHeight - lineHeight(16)) / 2);
    children.push(emptyNode);
  }
  if (kind === "select") {
    children.push(iconNode("Open", "ArrowDropDown", glyphSize, errorColor ?? ctx.theme.muted, w - glyphSize - 8, Math.round((fieldHeight - glyphSize) / 2)));
  }
  const fieldName = label || placeholder || (kind === "select" ? "Select" : kind === "textarea" ? "Text area" : "Input");
  const fieldNode = createNode("frame", {
    name: fieldName,
    x: 0,
    y: 0,
    w,
    h: fieldHeight,
    fill,
    radius,
    border,
    component: kind,
    children,
  });
  if (style.opacity !== undefined) fieldNode.opacity = style.opacity;
  if (!helper) return fieldNode;
  const helperNode = makeText(helper, w, 12, 400, errorColor ?? ctx.theme.muted, "left", "Helper text");
  helperNode.x = 4;
  helperNode.y = fieldHeight + 4;
  const outer = createNode("frame", {
    name: fieldName,
    x: 0,
    y: 0,
    w,
    h: fieldHeight + 4 + helperNode.h,
    fill: "none",
    radius: 0,
    children: [fieldNode, helperNode],
  });
  if (style.opacity !== undefined) outer.opacity = style.opacity;
  return outer;
}

// ------------------------------------------------------------ toggles and small controls

function toggleControl(kind: "checkbox" | "switch" | "radio", checked: boolean, ctx: RenderContext, withComponent = true): DesignNode {
  if (kind === "switch") {
    const track = createNode("frame", {
      name: "Switch",
      x: 0,
      y: 0,
      w: 40,
      h: 22,
      fill: checked ? ctx.theme.primary : ctx.theme.border,
      radius: 999,
      ...(withComponent ? { component: "switch" } : {}),
      children: [
        createNode("ellipse", {
          name: "Thumb",
          x: checked ? 20 : 2,
          y: 2,
          w: 18,
          h: 18,
          fill: "#FFFFFF",
          radius: 0,
          border: { color: ctx.theme.border, width: 1 },
        }),
      ],
    });
    return track;
  }
  if (kind === "radio") {
    const control = createNode("frame", {
      name: "Radio",
      x: 0,
      y: 0,
      w: 20,
      h: 20,
      fill: ctx.theme.surface,
      radius: 999,
      border: { color: checked ? ctx.theme.primary : ctx.theme.border, width: 2 },
      ...(withComponent ? { component: "radio" } : {}),
      children: checked ? [createNode("ellipse", { name: "Dot", x: 4, y: 4, w: 8, h: 8, fill: ctx.theme.primary, radius: 0 })] : [],
    });
    return control;
  }
  const control = createNode("frame", {
    name: "Checkbox",
    x: 0,
    y: 0,
    w: 20,
    h: 20,
    fill: checked ? ctx.theme.primary : ctx.theme.surface,
    radius: 2,
    border: { color: checked ? ctx.theme.primary : ctx.theme.border, width: 2 },
    ...(withComponent ? { component: "checkbox" } : {}),
    children: checked ? [iconNode("Checked", "Check", 14, ctx.theme.onPrimary, 3, 3)] : [],
  });
  return control;
}

function toggleKindOf(element: JsxElement): "checkbox" | "switch" | "radio" | null {
  const tag = element.tag;
  if (tag === "Checkbox") return "checkbox";
  if (tag === "Switch") return "switch";
  if (tag === "Radio") return "radio";
  if (tag === "input") {
    const type = stringAttr(element, "type");
    const classes = stringAttr(element, "className", "class")?.split(/\s+/) ?? [];
    if (type === "checkbox" || classes.includes("checkbox") || classes.includes("toggle"))
      return classes.includes("toggle") || classes.includes("switch") ? "switch" : "checkbox";
    if (type === "radio" || classes.includes("radio")) return "radio";
  }
  if (tag === "label" || tag === "span") {
    const classes = stringAttr(element, "className", "class")?.split(/\s+/) ?? [];
    if (classes.includes("toggle")) return "switch";
    if (classes.includes("checkbox")) return "checkbox";
    if (classes.includes("radio")) return "radio";
  }
  return null;
}

function renderToggleElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const kind = toggleKindOf(element);
  if (!kind) return null;
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const checked = boolAttr(element, "checked") || boolAttr(element, "defaultChecked") || boolAttr(element, "defaultChecked");
  const label = stringAttrText(element, ctx, "label", "aria-label", "ariaLabel");
  const w = Math.max(1, Math.round(width));
  if (!label) {
    const control = toggleControl(kind, checked, ctx);
    if (style.opacity !== undefined) control.opacity = style.opacity;
    return control;
  }
  const control = toggleControl(kind, checked, ctx, false);
  const text = makeText(label, Math.max(10, w - control.w - 8), 15, 400, style.color ?? ctx.color ?? ctx.theme.text, "left");
  const rowHeight = Math.max(control.h, text.h);
  control.y = Math.round((rowHeight - control.h) / 2);
  text.x = control.w + 8;
  text.y = Math.round((rowHeight - text.h) / 2);
  const row = createNode("frame", {
    name: label,
    x: 0,
    y: 0,
    w: Math.min(w, control.w + 8 + text.w),
    h: rowHeight,
    fill: "none",
    radius: 0,
    component: kind,
    children: [control, text],
  });
  if (style.opacity !== undefined) row.opacity = style.opacity;
  return row;
}

function renderFormControlLabel(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx).trim();
  const controlProp = element.attrs.control;
  let kind: "checkbox" | "switch" | "radio" = "checkbox";
  let checked = false;
  if (controlProp?.kind === "jsx") {
    const control = controlProp.node;
    kind = toggleKindOf(control) ?? (control.tag === "Switch" ? "switch" : control.tag === "Radio" ? "radio" : "checkbox");
    checked = boolAttr(control, "checked") || boolAttr(control, "defaultChecked");
    if (controlProp.node.children.length > 0 && control.tag !== "Checkbox" && control.tag !== "Switch" && control.tag !== "Radio") {
      // e.g. control={<Checkbox checked />}
      const kindFromChild = control.children.find((child): child is JsxElement => child.kind === "element" && toggleKindOf(child) !== null);
      if (kindFromChild) {
        kind = toggleKindOf(kindFromChild)!;
        checked = checked || boolAttr(kindFromChild, "checked") || boolAttr(kindFromChild, "defaultChecked");
      }
    }
  } else if (boolAttr(element, "checked")) checked = true;
  const control = toggleControl(kind, checked, ctx, false);
  const text = label ? makeText(label, Math.max(10, width - control.w - 8), 15, 400, ctx.color ?? ctx.theme.text, "left") : null;
  const rowHeight = Math.max(control.h, text?.h ?? 0);
  const contentWidth = control.w + (text ? 8 + text.w : 0);
  const row = createNode("frame", {
    name: label || (kind === "switch" ? "Switch" : kind === "radio" ? "Radio" : "Checkbox"),
    x: 0,
    y: 0,
    w: Math.min(width, Math.max(1, contentWidth)),
    h: rowHeight,
    fill: "none",
    radius: 0,
    component: kind,
    children: [],
  });
  control.x = 0;
  control.y = Math.round((rowHeight - control.h) / 2);
  row.children.push(control);
  if (text) {
    text.x = control.w + 8;
    text.y = Math.round((rowHeight - text.h) / 2);
    row.children.push(text);
  }
  const style = boxStyleOf(element, ctx);
  if (style.opacity !== undefined) row.opacity = style.opacity;
  return row;
}

function renderSlider(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const w = Math.max(40, Math.round(width));
  const value = attrPrimitive(element.attrs.value) ?? attrPrimitive(element.attrs.defaultValue);
  const percent = typeof value === "number" ? Math.max(0, Math.min(100, value)) : 50;
  const label = stringAttrText(element, ctx, "label", "aria-label");
  const children: DesignNode[] = [];
  const track = createNode("frame", {
    name: "Track",
    x: 0,
    y: 0,
    w,
    h: 4,
    fill: ctx.theme.subtle,
    radius: 2,
    children: [
      createNode("rect", {
        name: "Fill",
        x: 0,
        y: 0,
        w: Math.max(1, Math.round((w * percent) / 100)),
        h: 4,
        fill: style.color ?? ctx.theme.primary,
        radius: 2,
      }),
      createNode("ellipse", {
        name: "Knob",
        x: Math.max(0, Math.round((w * percent) / 100) - 8),
        y: -6,
        w: 16,
        h: 16,
        fill: style.color ?? ctx.theme.primary,
        radius: 0,
      }),
    ],
  });
  if (label) {
    const textNode = makeText(label, w, 14, 400, ctx.theme.text, "left");
    track.y = textNode.h + 8;
    children.push(textNode, track);
    const node = createNode("frame", { name: label, x: 0, y: 0, w, h: textNode.h + 8 + 16, fill: "none", radius: 0, component: "slider", children });
    if (style.opacity !== undefined) node.opacity = style.opacity;
    return node;
  }
  children.push(track);
  const node = createNode("frame", { name: "Slider", x: 0, y: 0, w, h: 16, fill: "none", radius: 0, component: "slider", children });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderChip(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx).trim();
  const textWidth = label ? textWidthOf(label, 13, 500) : 24;
  const w = style.fullWidth ? width : Math.min(width, Math.max(28, textWidth + 24));
  const colorAttr = stringAttr(element, "color");
  const accent = resolveThemeColor(colorAttr, ctx) ?? classColorIntent(style, ctx) ?? ctx.theme.primary;
  const filled = colorAttr !== undefined || classColorIntent(style, ctx) !== undefined || style.fill !== undefined;
  const fill = style.fill ?? (filled ? backgroundTint(accent, 0.14) : ctx.theme.subtle);
  const textColor = style.color ?? (filled ? accent : ctx.theme.text);
  const children = label ? [makeText(label, Math.max(10, w - 20), 13, 500, textColor, "left")] : [];
  if (children[0]) {
    children[0].x = 10;
    children[0].y = Math.round((24 - children[0].h) / 2);
  }
  const node = createNode("frame", {
    name: label || "Chip",
    x: 0,
    y: 0,
    w,
    h: style.height ?? 24,
    fill,
    radius: style.radius ?? 999,
    border: style.border ?? null,
    component: "chip",
    children,
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderAvatar(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const size = Math.max(20, Math.round(style.height ?? style.width ?? 40));
  const w = Math.min(width, size);
  const text = elementText(element, ctx).trim();
  const src = stringAttrText(element, ctx, "src");
  const stored = src && ctx.imageResolver ? ctx.imageResolver(src) : null;
  if (stored) {
    const node = createNode("rect", { name: "Avatar", x: 0, y: 0, w: Math.min(w, size), h: size, fill: "none", radius: 999, image: stored });
    if (style.opacity !== undefined) node.opacity = style.opacity;
    return node;
  }
  if (text) {
    const label = makeText(text.slice(0, 2).toUpperCase() || "?", w, 14, 600, ctx.theme.surface, "center", "Avatar");
    label.x = 0;
    label.y = Math.round((size - label.h) / 2);
    return createNode("frame", {
      name: "Avatar",
      x: 0,
      y: 0,
      w,
      h: size,
      fill: style.fill ?? ctx.theme.muted,
      radius: 999,
      border: style.border ?? null,
      component: "avatar",
      children: [label],
    });
  }
  const icon = iconNode("Avatar", "Person", Math.round(size * 0.55), ctx.theme.muted, Math.round((w - size * 0.55) / 2), Math.round((size - size * 0.55) / 2));
  const node = createNode("frame", {
    name: "Avatar",
    x: 0,
    y: 0,
    w,
    h: size,
    fill: style.fill ?? ctx.theme.subtle,
    radius: 999,
    border: style.border ?? null,
    component: "avatar",
    children: [icon],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderImage(element: JsxElement, width: number, ctx: RenderContext, defaultHeight?: number): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const alt = stringAttrText(element, ctx, "alt", "title", "aria-label") ?? "Image";
  const src = stringAttrText(element, ctx, "src", "image");
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(style.height ?? defaultHeight ?? Math.min(240, Math.max(80, w * 0.56))));
  const stored = src && ctx.imageResolver ? ctx.imageResolver(src) : null;
  if (stored) {
    const node = createNode("rect", { name: alt, x: 0, y: 0, w, h, fill: "none", radius: style.radius ?? 4, image: stored });
    if (style.opacity !== undefined) node.opacity = style.opacity;
    return node;
  }
  const iconSize = Math.min(40, Math.max(16, Math.min(w, h) * 0.35));
  const icon = iconNode("Image", "Image", Math.round(iconSize), "#A9B3BD", Math.round((w - iconSize) / 2), Math.round((h - iconSize) / 2));
  const node = createNode("frame", {
    name: alt,
    x: 0,
    y: 0,
    w,
    h,
    fill: style.fill ?? ctx.theme.subtle,
    radius: style.radius ?? 4,
    border: style.border ?? null,
    children: h >= 32 && w >= 32 ? [icon] : [],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderProgress(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const w = Math.max(20, Math.round(width));
  const value = attrPrimitive(element.attrs.value);
  const percent = typeof value === "number" ? Math.max(0, Math.min(100, value)) : 60;
  const fill = style.color ?? ctx.theme.primary;
  const node = createNode("frame", {
    name: "Progress",
    x: 0,
    y: 0,
    w,
    h: style.height ?? 6,
    fill: style.fill ?? ctx.theme.subtle,
    radius: 3,
    component: "progress",
    children: [createNode("rect", { name: "Value", x: 0, y: 0, w: Math.max(2, Math.round((w * percent) / 100)), h: style.height ?? 6, fill, radius: 3 })],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderSpinner(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const size = Math.min(Math.max(20, style.height ?? 28), width, 64);
  const node = createNode("frame", {
    name: "Loading",
    x: 0,
    y: 0,
    w: size,
    h: size,
    fill: "none",
    radius: 0,
    component: "spinner",
    children: [
      createNode("ellipse", {
        name: "Spinner",
        x: 2,
        y: 2,
        w: size - 4,
        h: size - 4,
        fill: "none",
        radius: 0,
        border: { color: style.color ?? ctx.theme.primary, width: 3 },
      }),
    ],
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderSkeleton(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const variant = stringAttr(element, "variant");
  const circular = variant === "circular";
  const w = circular ? Math.min(width, 40) : style.width !== undefined ? Math.min(width, style.width) : width;
  const h = style.height ?? (circular ? 40 : variant === "text" ? 16 : 48);
  const node = createNode(circular ? "ellipse" : "rect", {
    name: "Skeleton",
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(w)),
    h: Math.round(h),
    fill: style.fill ?? ctx.theme.subtle,
    radius: circular ? 0 : 4,
    component: "skeleton",
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderDivider(element: JsxElement, width: number, ctx: RenderContext): DesignNode {
  const style = boxStyleOf(element, ctx);
  const vertical = stringAttr(element, "orientation") === "vertical";
  const color = style.border?.color ?? style.fill ?? ctx.theme.border;
  if (vertical)
    return createNode("rect", {
      name: "Divider",
      x: 0,
      y: 0,
      w: style.border?.width ?? 1,
      h: Math.max(8, style.height ?? 24),
      fill: color === "none" ? ctx.theme.border : color,
      radius: 0,
      component: "divider",
    });
  return createNode("rect", {
    name: "Divider",
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(width)),
    h: style.border?.width ?? 1,
    fill: color === "none" ? ctx.theme.border : color,
    radius: 0,
    component: "divider",
  });
}

// ------------------------------------------------------------ layout

interface LayoutResult {
  children: DesignNode[];
  height: number;
  width: number;
}

function isWhitespaceChild(child: JsxChild): boolean {
  if (child.kind === "text") return cleanInline(child.value) === "";
  if (child.kind === "expr") {
    if (child.value.kind === "jsx") return false;
    if (child.value.kind === "raw") return !child.value.text.trim();
    const text = valueToString(
      child.value,
      { values: {}, messages: {}, theme: THEMES.base, framework: "base", inTableHead: false, screenWidth: 390, depth: 0 },
      true,
    );
    return !text?.trim();
  }
  return false;
}

function isButtonLike(element: JsxElement, style: BoxStyle): boolean {
  if (["Button", "LoadingButton", "IconButton", "Fab", "ToggleButton"].includes(element.tag)) return true;
  if (element.tag === "button") return true;
  if (hasButtonClass(style) && ["a", "div", "span", "label"].includes(element.tag)) return true;
  return false;
}

function labelControlDescendant(element: JsxElement): JsxElement | null {
  for (const child of element.children) {
    if (child.kind !== "element") continue;
    if (["input", "textarea", "select", "TextField", "Select", "Autocomplete", "Checkbox", "Switch", "Radio", "Slider"].includes(child.tag)) return child;
    const style = stringAttr(child, "className", "class") ?? "";
    if (/\b(input|select|textarea|checkbox|toggle|radio|range)\b/.test(style)) return child;
    const nested = labelControlDescendant(child);
    if (nested) return nested;
  }
  return null;
}

function naturalWidthOfElement(element: JsxElement, ctx: RenderContext, provided?: BoxStyle): number | null {
  const style = provided ?? boxStyleOf(element, ctx);
  if (style.hidden) return 0;
  if (style.width !== undefined) return style.width;
  if (style.widthPercent !== undefined || style.fullWidth) return null;
  const tag = element.tag;
  if (tag === "label") {
    const control = labelControlDescendant(element);
    if (control) {
      const kind = toggleKindOf(control);
      if (!kind) return null;
      const text = normalizeText(textParts(element.children, ctx));
      const controlWidth = kind === "switch" ? 40 : 20;
      return controlWidth + (text ? 8 + textWidthOf(text, 15, 400) : 0);
    }
  }
  if (isTextTag(tag)) {
    const info = textInfoFor(element, ctx);
    return info ? textWidthOf(info.value, info.fontSize, info.fontWeight) : 0;
  }
  if (tag === "Tab") {
    const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
    return label ? textWidthOf(label, 14, 600) + 32 : 64;
  }
  if (isButtonLike(element, style)) {
    const info = buttonMetrics(element, ctx);
    return info.fullWidth ? null : info.width;
  }
  const icon = elementIconName(element);
  if (icon) return 24;
  if (tag === "Chip" || style.classes.includes("badge")) {
    const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
    return (label ? textWidthOf(label, 13, 500) : 24) + 24;
  }
  if (tag === "FormControlLabel") {
    const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
    return 28 + (label ? textWidthOf(label, 15, 400) : 0);
  }
  const toggleKind = toggleKindOf(element);
  if (toggleKind) {
    const controlWidth = toggleKind === "switch" ? 40 : 20;
    const label = stringAttrText(element, ctx, "label");
    return controlWidth + (label ? 8 + textWidthOf(label, 15, 400) : 0);
  }
  if (tag === "Avatar") return style.height ?? 40;
  if (tag === "CircularProgress") return 28;
  if (tag === "Skeleton") return stringAttr(element, "variant") === "circular" ? 40 : 80;
  if (tag === "Divider" || tag === "hr") return stringAttr(element, "orientation") === "vertical" ? 1 : null;
  if (tag === "Slider" || (tag === "input" && (stringAttr(element, "type") === "range" || style.classes.includes("range")))) return null;
  if (tag === "ListItemIcon" || tag === "ListItemAvatar") return tag === "ListItemAvatar" ? 40 : 24;
  if (tag === "CardMedia" || tag === "img") return null;
  if (
    [
      "form",
      "section",
      "main",
      "header",
      "footer",
      "nav",
      "article",
      "aside",
      "ul",
      "ol",
      "fieldset",
      "FormControl",
      "FormGroup",
      "RadioGroup",
      "TextField",
      "Select",
      "Autocomplete",
    ].includes(tag)
  )
    return null;
  if (element.fragment) {
    if (element.children.length === 1) {
      const only = element.children[0];
      if (only.kind === "element") return naturalWidthOfElement(only, ctx);
      if (only.kind === "text") return textWidthOf(cleanInline(only.value), ctx.fontSize ?? 16, ctx.fontWeight ?? 400);
    }
    return null;
  }
  if (/^[A-Za-z]/.test(tag) && !isTextTag(tag) && !tag.includes(".")) {
    if (style.classes.some((token) => token === "avatar")) return 40;
  }
  return null;
}

function naturalWidthOfChild(child: JsxChild, ctx: RenderContext): number | null {
  if (child.kind === "text") {
    const text = cleanInline(child.value);
    if (!text) return null;
    return textWidthOf(text, ctx.fontSize ?? 16, ctx.fontWeight ?? 400);
  }
  if (child.kind === "expr") {
    if (child.value.kind === "jsx") return naturalWidthOfElement(child.value.node, ctx);
    const text = valueToString(child.value, ctx, true);
    if (text === undefined) return null;
    const cleaned = cleanInline(text);
    if (!cleaned) return null;
    return textWidthOf(cleaned, ctx.fontSize ?? 16, ctx.fontWeight ?? 400);
  }
  return naturalWidthOfElement(child, ctx);
}

const COMPACT_TAGS = new Set([
  "Button",
  "LoadingButton",
  "IconButton",
  "Fab",
  "ToggleButton",
  "Chip",
  "Avatar",
  "Checkbox",
  "Switch",
  "Radio",
  "FormControlLabel",
  "Tab",
  "ListItemIcon",
  "ListItemAvatar",
  "CircularProgress",
]);

function isCompactElement(element: JsxElement, ctx: RenderContext, style: BoxStyle): boolean {
  if (style.fullWidth || style.width !== undefined || style.widthPercent !== undefined) return false;
  if (COMPACT_TAGS.has(element.tag)) return true;
  if (isButtonLike(element, style)) return true;
  if (style.classes.includes("btn") || style.classes.includes("badge") || style.classes.includes("avatar")) return true;
  const icon = elementIconName(element);
  if (icon) return true;
  if (toggleKindOf(element)) return true;
  if (element.tag === "label" && labelControlDescendant(element)) {
    const control = labelControlDescendant(element)!;
    return Boolean(toggleKindOf(control));
  }
  return false;
}

function columnWidthFor(child: JsxChild, innerWidth: number, ctx: RenderContext, align: BoxStyle["align"]): number {
  if (child.kind !== "element") return innerWidth;
  const style = boxStyleOf(child, ctx);
  if (style.hidden) return 0;
  if (style.widthPercent !== undefined) return Math.max(1, Math.min(innerWidth, (innerWidth * style.widthPercent) / 100));
  if (style.width !== undefined) return Math.max(1, Math.min(innerWidth, style.width));
  if (style.fullWidth) return innerWidth;
  if (align !== "stretch" && isCompactElement(child, ctx, style)) {
    const natural = naturalWidthOfElement(child, ctx, style);
    if (natural !== null) return Math.max(1, Math.min(innerWidth, natural));
  }
  return innerWidth;
}

function renderChild(child: JsxChild, width: number, ctx: RenderContext): DesignNode | null {
  if (child.kind === "text") {
    const text = cleanInline(child.value);
    if (!text) return null;
    return makeText(text, width, ctx.fontSize ?? 16, ctx.fontWeight ?? 400, ctx.color ?? ctx.theme.text, ctx.align ?? "left");
  }
  if (child.kind === "expr") {
    if (child.value.kind === "jsx") return renderElement(child.value.node, width, ctx);
    if (child.value.kind === "ident") {
      const resolved = ctx.values[child.value.name];
      if (resolved?.kind === "jsx") return renderElement(resolved.node, width, ctx);
    }
    const text = valueToString(child.value, ctx, true);
    if (text === undefined) return null;
    const cleaned = cleanInline(text);
    if (!cleaned) return null;
    return makeText(cleaned, width, ctx.fontSize ?? 16, ctx.fontWeight ?? 400, ctx.color ?? ctx.theme.text, ctx.align ?? "left");
  }
  return renderElement(child, width, ctx);
}

function layoutColumn(items: JsxChild[], innerWidth: number, ctx: RenderContext, style: BoxStyle, defaultGap: number): LayoutResult {
  const nodes: DesignNode[] = [];
  const gap = style.gap ?? defaultGap;
  let y = 0;
  for (const item of items) {
    if (isWhitespaceChild(item)) continue;
    const width = columnWidthFor(item, innerWidth, ctx, style.align);
    if (width <= 0) continue;
    const node = renderChild(item, width, ctx);
    if (!node) continue;
    if (nodes.length > 0) y += gap;
    const offset = style.align === "center" ? (innerWidth - node.w) / 2 : style.align === "end" ? innerWidth - node.w : 0;
    node.x = Math.round(Math.max(0, offset));
    node.y = Math.round(y);
    nodes.push(node);
    y += node.h;
  }
  return { children: nodes, height: y, width: innerWidth };
}

interface RowPlan {
  child: JsxChild;
  fixed?: number;
  weight?: number;
  style?: BoxStyle;
}

function planRowItem(child: JsxChild, innerWidth: number, ctx: RenderContext): RowPlan | null {
  if (isWhitespaceChild(child)) return null;
  if (child.kind === "element") {
    const style = boxStyleOf(child, ctx);
    if (style.hidden) return null;
    if (style.widthPercent !== undefined && style.width === undefined) {
      const width = Math.min(innerWidth, (innerWidth * style.widthPercent) / 100);
      return { child, fixed: Math.max(1, width), style };
    }
    if (style.width !== undefined) return { child, fixed: Math.max(1, Math.min(innerWidth, style.width)), style };
    if (style.flex !== undefined) {
      if (style.flex > 0) return { child, weight: style.flex, style };
      const natural = naturalWidthOfElement(child, ctx, style);
      if (natural !== null) return { child, fixed: Math.min(innerWidth, Math.max(1, natural)), style };
      return { child, weight: 1, style };
    }
    if (style.fullWidth) return { child, weight: 1, style };
    const natural = naturalWidthOfElement(child, ctx, style);
    if (natural !== null) return { child, fixed: Math.min(innerWidth, Math.max(1, natural)), style };
    return { child, weight: 1, style };
  }
  const natural = naturalWidthOfChild(child, ctx);
  if (natural === null) return null;
  if (natural <= 0) return null;
  return { child, fixed: natural };
}

function layoutRow(
  items: JsxChild[],
  innerWidth: number,
  ctx: RenderContext,
  style: BoxStyle,
  defaultGap: number,
  defaultAlign?: BoxStyle["align"],
  defaultJustify?: BoxStyle["justify"],
): LayoutResult {
  const plans = items.map((item) => planRowItem(item, innerWidth, ctx)).filter((plan): plan is RowPlan => plan !== null);
  if (plans.length === 0) return { children: [], height: 0, width: innerWidth };
  const gap = style.gap ?? defaultGap;
  const available = Math.max(1, innerWidth - gap * (plans.length - 1));
  let fixedTotal = plans.reduce((sum, plan) => sum + (plan.fixed ?? 0), 0);
  const flexPlans = plans.filter((plan) => plan.weight !== undefined && plan.weight > 0);
  if (fixedTotal > available) {
    const scale = available / fixedTotal;
    for (const plan of plans)
      if (plan.fixed !== undefined) {
        plan.fixed = Math.max(1, plan.fixed * scale);
      }
    fixedTotal = plans.reduce((sum, plan) => sum + (plan.fixed ?? 0), 0);
  }
  const remaining = Math.max(0, available - fixedTotal);
  const totalWeight = flexPlans.reduce((sum, plan) => sum + (plan.weight ?? 1), 0);
  const widths = plans.map((plan) => {
    if (plan.fixed !== undefined) return plan.fixed;
    if (totalWeight <= 0) return 1;
    return Math.max(1, (remaining * (plan.weight ?? 1)) / totalWeight);
  });
  const rendered: DesignNode[] = [];
  for (let index = 0; index < plans.length; index += 1) {
    const node = renderChild(plans[index].child, widths[index], ctx);
    if (node) rendered.push(node);
  }
  if (rendered.length === 0) return { children: [], height: 0, width: innerWidth };
  const total = rendered.reduce((sum, node) => sum + node.w, 0) + gap * (rendered.length - 1);
  const leftover = Math.max(0, innerWidth - total);
  const justify = style.justify ?? defaultJustify ?? "start";
  let x = justify === "center" ? leftover / 2 : justify === "end" ? leftover : 0;
  const extraGap = justify === "between" && rendered.length > 1 ? leftover / (rendered.length - 1) : 0;
  const height = Math.max(...rendered.map((node) => node.h));
  const align = style.align ?? defaultAlign ?? "center";
  for (const node of rendered) {
    const y = align === "center" ? (height - node.h) / 2 : align === "end" ? height - node.h : 0;
    node.x = Math.round(x);
    node.y = Math.round(y);
    x += node.w + gap + extraGap;
  }
  return { children: rendered, height, width: innerWidth };
}

const BREAKPOINTS: Array<[string, number]> = [
  ["xs", 0],
  ["sm", 600],
  ["md", 900],
  ["lg", 1200],
  ["xl", 1536],
];

function gridSpanOf(element: JsxElement, columns: number, ctx: RenderContext, defaultSpan: number): number {
  const style = boxStyleOf(element, ctx);
  for (const token of style.classes) {
    const match = token.match(/^col-span-(\d+)$/);
    if (match) return Math.max(1, Math.min(columns, Number(match[1])));
  }
  const entries: Record<string, number> = {};
  for (const [name] of BREAKPOINTS) {
    const value = attrPrimitive(element.attrs[name]);
    const number = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : undefined;
    if (number !== undefined) entries[name] = number;
  }
  let direct: number | undefined;
  const sizeAttr = element.attrs.size;
  if (sizeAttr) {
    const primitive = attrPrimitive(sizeAttr);
    if (typeof primitive === "number") direct = primitive;
    else if (typeof primitive === "string" && /^\d+$/.test(primitive)) direct = Number(primitive);
    else if (sizeAttr.kind === "raw") {
      const map = readObjectExpression(sizeAttr.text);
      if (map) {
        for (const [name] of BREAKPOINTS) {
          const raw = map[name];
          if (!raw) continue;
          const value = primitiveRaw(raw);
          if (typeof value === "number") entries[name] = value;
        }
      }
    }
  }
  let chosen: number | undefined = direct;
  for (const [name, min] of BREAKPOINTS) if (ctx.screenWidth >= min && entries[name] !== undefined) chosen = entries[name];
  if (chosen === undefined) {
    for (const [name] of BREAKPOINTS) {
      if (entries[name] !== undefined) {
        chosen = entries[name];
        break;
      }
    }
  }
  const span = chosen ?? defaultSpan;
  return Math.max(1, Math.min(columns, Math.round(span)));
}

function layoutGrid(
  items: JsxChild[],
  innerWidth: number,
  ctx: RenderContext,
  style: BoxStyle,
  columns: number,
  defaultSpan: number,
  defaultGap: number,
  defaultAlign?: BoxStyle["align"],
): LayoutResult {
  const gap = style.gap ?? defaultGap;
  const cols = Math.max(1, Math.round(columns));
  const colWidth = Math.max(1, (innerWidth - gap * (cols - 1)) / cols);
  const entries: Array<{ child: JsxChild; span: number; width: number }> = [];
  for (const child of items) {
    if (isWhitespaceChild(child)) continue;
    if (child.kind === "element") {
      const childStyle = boxStyleOf(child, ctx);
      if (childStyle.hidden) continue;
      const span = gridSpanOf(child, cols, ctx, defaultSpan);
      entries.push({ child, span, width: colWidth * span + gap * (span - 1) });
    } else {
      entries.push({ child, span: 1, width: colWidth });
    }
  }
  if (entries.length === 0) return { children: [], height: 0, width: innerWidth };
  const nodes: DesignNode[] = [];
  const align = style.align ?? defaultAlign ?? "start";
  let y = 0;
  let line: Array<{ child: JsxChild; span: number; width: number; x: number }> = [];
  let used = 0;
  const flush = (): void => {
    if (line.length === 0) return;
    const rendered: Array<{ node: DesignNode; x: number }> = [];
    for (const entry of line) {
      const node = renderChild(entry.child, entry.width, ctx);
      if (node) rendered.push({ node, x: entry.x });
    }
    if (rendered.length > 0) {
      const lineHeight = Math.max(...rendered.map((entry) => entry.node.h));
      for (const entry of rendered) {
        entry.node.x = Math.round(entry.x);
        entry.node.y = Math.round(y + (align === "center" ? (lineHeight - entry.node.h) / 2 : align === "end" ? lineHeight - entry.node.h : 0));
        nodes.push(entry.node);
      }
      y += lineHeight + gap;
    }
    line = [];
    used = 0;
  };
  for (const entry of entries) {
    const span = Math.min(entry.span, cols);
    if (used > 0 && used + span > cols) flush();
    line.push({ ...entry, span, x: used * (colWidth + gap) });
    used += span;
    if (used >= cols) flush();
  }
  flush();
  return { children: nodes, height: nodes.length > 0 ? Math.max(0, y - gap) : 0, width: innerWidth };
}

// ------------------------------------------------------------ containers

interface ContainerOptions {
  name?: string;
  component?: string;
  dir?: "row" | "column";
  gap?: number;
  pad?: number | [number, number, number, number];
  fill?: string;
  border?: Border | null;
  shadow?: BoxShadow | null;
  radius?: number;
  align?: BoxStyle["align"];
  justify?: BoxStyle["justify"];
  minHeight?: number;
  childContext?: Partial<RenderContext>;
  children?: JsxChild[];
  defaultSpan?: number;
  grid?: boolean;
}

function padTuple(value: number | [number, number, number, number] | undefined): [number, number, number, number] | undefined {
  if (value === undefined) return undefined;
  return typeof value === "number" ? [value, value, value, value] : [...value];
}

function renderContainer(element: JsxElement, width: number, ctx: RenderContext, options: ContainerOptions = {}): DesignNode | null {
  const base: Partial<BoxStyle> = {
    pad: padTuple(options.pad),
    fill: options.fill,
    border: options.border,
    shadow: options.shadow,
    radius: options.radius,
    fullWidth: false,
  };
  const style = boxStyleOf(element, ctx, base);
  if (style.hidden) return null;
  const w = Math.max(1, Math.round(width));
  const pad = style.pad;
  const innerWidth = Math.max(1, w - pad[1] - pad[3]);
  const childCtx = options.childContext ? copyContext(ctx, { ...options.childContext, depth: ctx.depth + 1 }) : copyContext(ctx, { depth: ctx.depth + 1 });
  const items = options.children ?? element.children;
  const gap = style.gap ?? options.gap ?? 8;
  let layout: LayoutResult;
  if (style.grid) {
    const isMuiGrid = element.tag === "Grid";
    const columns = style.columns ?? (isMuiGrid ? 12 : 1);
    layout = layoutGrid(items, innerWidth, childCtx, style, columns, options.defaultSpan ?? (isMuiGrid ? columns : 1), gap, options.align);
  } else {
    const dir = style.dir ?? options.dir ?? "column";
    layout =
      dir === "row"
        ? layoutRow(items, innerWidth, childCtx, style, gap, options.align, options.justify)
        : layoutColumn(items, innerWidth, childCtx, style, gap);
  }
  const naturalHeight = pad[0] + layout.height + pad[2];
  const minHeight = options.minHeight ?? 0;
  const height = style.height !== undefined ? Math.max(style.height, naturalHeight) : Math.max(naturalHeight, minHeight);
  const extraTop = height > naturalHeight ? Math.floor((height - naturalHeight) / 2) : 0;
  const fill = style.fill ?? options.fill ?? "none";
  const border = style.border !== undefined ? style.border : (options.border ?? null);
  const shadow = style.shadow !== undefined ? style.shadow : (options.shadow ?? null);
  const radius = style.radius ?? options.radius ?? 0;
  const hasVisual =
    (fill !== "none" && fill !== undefined) ||
    Boolean(border) ||
    Boolean(shadow) ||
    radius > 0 ||
    style.height !== undefined ||
    pad.some((value) => value > 0) ||
    Boolean(options.component) ||
    minHeight > 0;
  if (layout.children.length === 0 && !hasVisual) return null;
  for (const child of layout.children) {
    child.x += pad[3];
    child.y += pad[0] + extraTop;
  }
  const name = stringAttrText(element, ctx, "aria-label") ?? options.name ?? (element.tag ? humanize(element.tag) : "Group");
  const node = createNode("frame", {
    name,
    x: 0,
    y: 0,
    w,
    h: Math.max(1, Math.round(height)),
    fill,
    radius,
    border,
    shadow: shadow ?? undefined,
    ...(options.component ? { component: options.component } : {}),
    children: layout.children,
  });
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

// ------------------------------------------------------------ semantic parts

function makeValueElement(value: JsxValue, variant: string, color?: string, extraSx?: string): JsxChild | null {
  if (value.kind === "jsx") return value.node;
  if (value.kind === "raw" && !value.text.trim()) return null;
  const attrs: Record<string, JsxValue> = { variant: { kind: "string", value: variant } };
  if (color) attrs.color = { kind: "string", value: color };
  if (extraSx) attrs.sx = { kind: "raw", text: extraSx };
  return { kind: "element", tag: "Typography", fragment: false, attrs, children: [{ kind: "expr", value }] };
}

function makeBoxElement(children: JsxChild[], sx: string): JsxElement {
  return { kind: "element", tag: "Box", fragment: false, attrs: { sx: { kind: "raw", text: sx } }, children };
}

function renderLabelWrapper(element: JsxElement, control: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const text = normalizeText(textParts(element.children, ctx));
  const toggle = toggleKindOf(control);
  if (toggle) {
    const checked = boolAttr(control, "checked") || boolAttr(control, "defaultChecked");
    const box = toggleControl(toggle, checked, ctx, false);
    const labelNode = text ? makeText(text, Math.max(10, width - box.w - 8), 15, 400, style.color ?? ctx.color ?? ctx.theme.text, "left") : null;
    const rowHeight = Math.max(box.h, labelNode?.h ?? 0);
    const contentWidth = box.w + (labelNode ? 8 + labelNode.w : 0);
    const row = createNode("frame", {
      name: text || humanize(toggle),
      x: 0,
      y: 0,
      w: Math.min(width, Math.max(1, contentWidth)),
      h: rowHeight,
      fill: "none",
      radius: 0,
      component: toggle,
      children: [],
    });
    box.x = 0;
    box.y = Math.round((rowHeight - box.h) / 2);
    row.children.push(box);
    if (labelNode) {
      labelNode.x = box.w + 8;
      labelNode.y = Math.round((rowHeight - labelNode.h) / 2);
      row.children.push(labelNode);
    }
    if (style.opacity !== undefined) row.opacity = style.opacity;
    return row;
  }
  const field = renderField(control, width, ctx);
  if (!field) {
    if (!text) return null;
    return makeText(text, width, 14, 500, style.color ?? ctx.theme.text, "left");
  }
  if (!text) return field;
  const labelNode = makeText(text, width, 14, 500, style.color ?? ctx.theme.text, "left");
  const gap = 4;
  const node = createNode("frame", {
    name: text.slice(0, 40) || "Field",
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(width)),
    h: labelNode.h + gap + field.h,
    fill: style.fill ?? "none",
    radius: style.radius ?? 0,
    border: style.border ?? null,
    children: [],
  });
  labelNode.x = 0;
  labelNode.y = 0;
  field.x = 0;
  field.y = labelNode.h + gap;
  node.children.push(labelNode, field);
  if (style.opacity !== undefined) node.opacity = style.opacity;
  return node;
}

function renderCardHeader(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const title = element.attrs.title;
  const subheader = element.attrs.subheader;
  const hasContent = element.children.some((child) => !(child.kind === "text" && cleanInline(child.value) === ""));
  const left: JsxChild[] = [];
  if (hasContent) left.push(...element.children);
  else {
    if (title) {
      const child = makeValueElement(title, "h6", "text.primary", "{ fontSize: 18 }");
      if (child) left.push(child);
    }
    if (subheader) {
      const child = makeValueElement(subheader, "body2", "text.secondary");
      if (child) left.push(child);
    }
  }
  const rowChildren: JsxChild[] = [];
  if (left.length > 0) rowChildren.push(makeBoxElement(left, '{ flex: 1, display: "flex", flexDirection: "column", gap: 0.5 }'));
  const action = element.attrs.action;
  if (action?.kind === "jsx") rowChildren.push(action.node);
  if (rowChildren.length === 0) rowChildren.push(...element.children);
  return renderContainer(element, width, ctx, { name: "Card header", dir: "row", gap: 12, pad: [16, 16, 0, 16], align: "center", children: rowChildren });
}

function renderListItemText(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const children: JsxChild[] = [];
  const primary = element.attrs.primary;
  if (primary) {
    const child = makeValueElement(primary, "body1");
    if (child) children.push(child);
  }
  const secondary = element.attrs.secondary;
  if (secondary) {
    const child = makeValueElement(secondary, "body2", "text.secondary");
    if (child) children.push(child);
  }
  if (children.length === 0) children.push(...element.children);
  return renderContainer(element, width, ctx, { name: "List item text", dir: "column", gap: 2, pad: 0, children });
}

function renderTableRow(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const node = renderContainer(element, width, ctx, {
    name: "Row",
    dir: "row",
    gap: 0,
    pad: 0,
    align: "start",
    fill: ctx.inTableHead ? ctx.theme.subtle : undefined,
  });
  if (!node) return null;
  node.children.push(createNode("rect", { name: "Divider", x: 0, y: Math.max(0, node.h - 1), w: node.w, h: 1, fill: ctx.theme.border, radius: 0 }));
  return node;
}

function renderTab(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const style = boxStyleOf(element, ctx);
  if (style.hidden) return null;
  const label = stringAttrText(element, ctx, "label") ?? elementText(element, ctx);
  const value = stringAttrText(element, ctx, "value");
  let selected = boolAttr(element, "selected");
  if (!selected && ctx.tabsValue !== undefined && value !== undefined) selected = value === ctx.tabsValue;
  if (!selected && ctx.tabsValue === undefined && ctx.tabCount) selected = ctx.tabCount.seen === 0;
  if (ctx.tabCount) ctx.tabCount.seen += 1;
  const w = Math.max(1, Math.round(width));
  const height = Math.round(style.height ?? 48);
  const textNode = makeText(label || "Tab", Math.max(10, w - 16), 14, 600, selected ? ctx.theme.primary : ctx.theme.muted, "center");
  textNode.x = 8;
  textNode.y = Math.round((height - textNode.h) / 2);
  const children: DesignNode[] = [textNode];
  if (selected) children.push(createNode("rect", { name: "Indicator", x: 0, y: height - 2, w, h: 2, fill: ctx.theme.primary, radius: 1 }));
  return createNode("frame", { name: label || "Tab", x: 0, y: 0, w, h: height, fill: "none", radius: 0, component: "tab", children });
}

function renderTabs(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  const firstTab = element.children.find((child): child is JsxElement => child.kind === "element" && child.tag === "Tab");
  const tabsValue = stringAttrText(element, ctx, "value") ?? (firstTab ? stringAttrText(firstTab, ctx, "value") : undefined);
  const node = renderContainer(element, width, ctx, {
    name: "Tabs",
    dir: "row",
    gap: 0,
    pad: 0,
    align: "stretch",
    justify: "start",
    childContext: { tabsValue, tabCount: { seen: 0 } },
  });
  if (!node) return null;
  node.component = "tabs";
  node.children.push(createNode("rect", { name: "Divider", x: 0, y: Math.max(0, node.h - 1), w: node.w, h: 1, fill: ctx.theme.border, radius: 0 }));
  return node;
}

function alertOptions(element: JsxElement, ctx: RenderContext): ContainerOptions {
  const classes = classListOf(element, ctx);
  let severity = stringAttr(element, "severity");
  if (!severity) {
    if (classes.includes("alert-error")) severity = "error";
    else if (classes.includes("alert-warning")) severity = "warning";
    else if (classes.includes("alert-success")) severity = "success";
    else if (classes.includes("alert-info")) severity = "info";
    else severity = "info";
  }
  const color = resolveThemeColor(severity, ctx) ?? ctx.theme.info;
  return {
    name: "Alert",
    dir: "column",
    gap: 4,
    pad: [10, 16, 10, 16],
    fill: backgroundTint(color, 0.18),
    border: null,
    radius: 4,
    component: "alert",
    childContext: { color: ctx.theme.text },
  };
}

function semanticContainer(element: JsxElement, ctx: RenderContext): ContainerOptions | null {
  const tag = element.tag;
  const theme = ctx.theme;
  const classes = classListOf(element, ctx);
  const variant = stringAttr(element, "variant");
  if (classes.includes("card") || tag === "Card") {
    return {
      name: "Card",
      dir: "column",
      gap: 0,
      pad: 0,
      fill: theme.surface,
      radius: theme.cardRadius,
      shadow: variant === "outlined" ? null : theme.cardShadow,
      border: variant === "outlined" ? { color: theme.border, width: 1 } : null,
      component: "card",
    };
  }
  if (classes.includes("card-body") || tag === "CardContent") return { name: "Card content", dir: "column", gap: 12, pad: 16 };
  if (classes.includes("card-title")) return { name: "Card title", dir: "column", gap: 0, pad: 0, childContext: { fontSize: 18, fontWeight: 600 } };
  if (classes.includes("card-actions") || tag === "CardActions") return { name: "Card actions", dir: "row", gap: 8, pad: [8, 16, 16, 16], align: "center" };
  if (classes.includes("modal-box")) {
    return {
      name: "Dialog",
      dir: "column",
      gap: 12,
      pad: 24,
      fill: theme.surface,
      radius: 16,
      shadow: { x: 0, y: 8, blur: 24, spread: 0, color: "#00000029" },
      border: null,
      component: "dialog",
    };
  }
  if (classes.includes("alert") || tag === "Alert") return alertOptions(element, ctx);
  if (classes.includes("navbar")) return { name: "Navbar", dir: "row", gap: 12, pad: [8, 16, 8, 16], align: "center", minHeight: 64 };
  if (classes.includes("menu") || tag === "Menu") {
    const isMenu = tag === "Menu" || !["ul", "ol"].includes(tag);
    return isMenu
      ? { name: "Menu", dir: "column", gap: 0, pad: 8, fill: theme.surface, radius: theme.cardRadius, shadow: theme.cardShadow, component: "menu" }
      : { name: "Menu", dir: "column", gap: 4, pad: 0 };
  }
  if (classes.includes("menu-title"))
    return { name: "Menu title", dir: "column", gap: 0, pad: [8, 12, 4, 12], childContext: { fontSize: 12, fontWeight: 600, color: theme.muted } };
  if (classes.includes("table")) return { name: "Table", dir: "column", gap: 0, component: "table" };
  if (classes.includes("tabs")) {
    return null;
  }
  switch (tag) {
    case "Paper": {
      const elevation = attrPrimitive(element.attrs.elevation);
      const outlined = variant === "outlined";
      return {
        name: "Paper",
        dir: "column",
        gap: 8,
        pad: 16,
        fill: theme.surface,
        radius: theme.cardRadius,
        border: outlined ? { color: theme.border, width: 1 } : null,
        shadow: outlined || elevation === 0 ? null : theme.cardShadow,
      };
    }
    case "Dialog":
    case "dialog":
      return {
        name: "Dialog",
        dir: "column",
        gap: 0,
        pad: 0,
        fill: theme.surface,
        radius: 8,
        shadow: { x: 0, y: 8, blur: 24, spread: 0, color: "#00000029" },
        border: null,
        component: "dialog",
      };
    case "DialogTitle":
      return { name: "Dialog title", dir: "column", gap: 4, pad: [20, 24, 8, 24], childContext: { fontSize: 20, fontWeight: 600 } };
    case "DialogContent":
      return { name: "Dialog content", dir: "column", gap: 12, pad: [8, 24, 12, 24] };
    case "DialogActions":
      return { name: "Dialog actions", dir: "row", gap: 8, pad: [8, 24, 20, 24], justify: "end", align: "center" };
    case "AlertTitle":
      return { name: "Alert title", dir: "column", gap: 0, pad: 0, childContext: { fontWeight: 600 } };
    case "AppBar":
      return { name: "App bar", dir: "column", gap: 0, pad: 0, fill: theme.primary, radius: 0, childContext: { color: theme.onPrimary } };
    case "Toolbar":
      return { name: "Toolbar", dir: "row", gap: 8, pad: [12, 16, 12, 16], align: "center", minHeight: 64 };
    case "Container": {
      const side = ctx.screenWidth < 600 ? 16 : 24;
      return { name: "Container", dir: "column", gap: 16, pad: [0, side, 0, side] };
    }
    case "Stack":
      return { name: "Stack", dir: "column", gap: 8 };
    case "Box":
      return { name: "Box", dir: "column", gap: 8 };
    case "Grid":
      return { name: "Grid", dir: "column", gap: 16 };
    case "FormControl":
      return { name: "Form control", dir: "column", gap: 8 };
    case "FormGroup":
      return { name: "Form group", dir: "column", gap: 8 };
    case "RadioGroup":
      return { name: "Radio group", dir: boolAttr(element, "row") ? "row" : "column", gap: 8, align: "start" };
    case "List":
      return { name: "List", dir: "column", gap: 0, component: "list" };
    case "ListItem":
    case "ListItemButton": {
      const children = [...element.children];
      const action = element.attrs.secondaryAction;
      if (action?.kind === "jsx") children.push(action.node);
      let name = "";
      for (const child of element.children) if (child.kind === "text") name += child.value;
      name = name.trim() || (children[0] && children[0].kind === "element" ? elementText(children[0], ctx) : "") || "List item";
      return {
        name: name.slice(0, 40),
        dir: "row",
        gap: 12,
        pad: [8, 16, 8, 16],
        align: "center",
        minHeight: 48,
        fill: boolAttr(element, "selected") ? theme.subtle : undefined,
        children,
      };
    }
    case "ListItemIcon":
      return { name: "Icon", dir: "row", gap: 0, pad: 0, align: "center", justify: "center" };
    case "ListItemAvatar":
      return { name: "Avatar", dir: "row", gap: 0, pad: 0, align: "center" };
    case "MenuList":
      return { name: "Menu list", dir: "column", gap: 0, pad: 0 };
    case "MenuItem": {
      const children = [...element.children];
      const icon = element.attrs.startIcon;
      if (icon?.kind === "jsx") children.unshift(icon.node);
      return {
        name: (elementText(element, ctx) || "Menu item").slice(0, 40),
        dir: "row",
        gap: 8,
        pad: [8, 12, 8, 12],
        align: "center",
        minHeight: 40,
        fill: boolAttr(element, "selected") ? theme.subtle : undefined,
        children,
      };
    }
    case "TableContainer":
      return { name: "Table container", dir: "column", gap: 0 };
    case "Table":
    case "table":
      return { name: "Table", dir: "column", gap: 0, component: "table" };
    case "TableBody":
    case "tbody":
      return { name: "Table body", dir: "column", gap: 0 };
    case "TableFooter":
    case "tfoot":
      return { name: "Table footer", dir: "column", gap: 0 };
    case "TableCell":
    case "td":
    case "th":
      return {
        name: "Cell",
        dir: "column",
        gap: 4,
        pad: [10, 12, 10, 12],
        childContext: ctx.inTableHead || tag === "th" ? { fontWeight: 600 } : {},
      };
    case "Accordion":
      return { name: "Accordion", dir: "column", gap: 0, pad: 0, fill: theme.surface, border: { color: theme.border, width: 1 }, radius: 4, shadow: null };
    case "AccordionSummary": {
      const children: JsxChild[] = [...element.children, { kind: "element", tag: "ExpandMoreIcon", fragment: false, attrs: {}, children: [] }];
      return { name: "Accordion summary", dir: "row", gap: 8, pad: [8, 16, 8, 16], align: "center", minHeight: 48, children };
    }
    case "AccordionDetails":
      return { name: "Accordion details", dir: "column", gap: 8, pad: [8, 16, 16, 16] };
    case "Breadcrumbs":
      return { name: "Breadcrumbs", dir: "row", gap: 8, align: "center" };
    case "BottomNavigation":
      return { name: "Bottom navigation", dir: "row", gap: 0, pad: [4, 8, 4, 8], align: "center", justify: "between", minHeight: 56 };
    case "BottomNavigationAction":
      return { name: (elementText(element, ctx) || "Action").slice(0, 40), dir: "column", gap: 2, pad: [4, 8, 4, 8], align: "center" };
    case "Stepper":
      return { name: "Stepper", dir: "row", gap: 16, align: "start" };
    case "Step":
      return { name: "Step", dir: "column", gap: 4 };
    case "Fieldset":
    case "fieldset":
      return { name: "Fieldset", dir: "column", gap: 8, pad: 12, border: { color: theme.border, width: 1 }, radius: 4 };
    case "form":
      return { name: "Form", dir: "column", gap: 16 };
    case "nav":
      return { name: "Navigation", dir: "row", gap: 16, align: "center" };
    case "ul":
    case "ol":
      return { name: "List", dir: "column", gap: 6, pad: [0, 0, 0, 16] };
    case "li":
      return { name: (elementText(element, ctx) || "Item").slice(0, 40), dir: "column", gap: 4 };
    case "section":
    case "main":
    case "article":
    case "aside":
      return { name: humanize(tag), dir: "column", gap: 12 };
    case "header":
    case "footer":
      return { name: humanize(tag), dir: "column", gap: 8 };
    default:
      return null;
  }
}

// ------------------------------------------------------------ drawing

function renderElement(element: JsxElement, width: number, ctx: RenderContext): DesignNode | null {
  if (ctx.depth > 80) return null;
  const tag = element.tag;
  if (element.fragment || tag === "") return renderContainer(element, width, ctx, { name: "Group", dir: "column", gap: 8 });

  if (tag === "label") {
    const control = labelControlDescendant(element);
    if (control) return renderLabelWrapper(element, control, width, ctx);
  }
  if (isTextTag(tag)) return renderTextElement(element, width, ctx);

  const classes = classListOf(element, ctx);
  const buttonClass = classes.includes("btn") || classes.some((token) => token.startsWith("btn-"));
  const inputButton = tag === "input" && ["submit", "button", "reset"].includes(stringAttr(element, "type") ?? "");
  const isButton =
    ["Button", "LoadingButton", "IconButton", "Fab", "ToggleButton"].includes(tag) ||
    tag === "button" ||
    inputButton ||
    (buttonClass && ["a", "div", "span", "label", "input"].includes(tag));
  if (isButton) return renderButton(element, width, ctx);

  if (fieldKindOf(element) !== null) return renderField(element, width, ctx);
  if (toggleKindOf(element) !== null) return renderToggleElement(element, width, ctx);
  if (tag === "Slider" || (tag === "input" && (stringAttr(element, "type") === "range" || classes.includes("range")))) return renderSlider(element, width, ctx);
  if (tag === "FormControlLabel") return renderFormControlLabel(element, width, ctx);
  if (tag === "Chip" || classes.includes("badge")) return renderChip(element, width, ctx);
  if (tag === "Avatar") return renderAvatar(element, width, ctx);
  if (tag === "CardMedia")
    return renderImage(element, width, ctx, typeof attrPrimitive(element.attrs.height) === "number" ? (attrPrimitive(element.attrs.height) as number) : 140);
  if (tag === "img") return renderImage(element, width, ctx);
  if (tag === "LinearProgress" || tag === "progress" || classes.includes("progress")) return renderProgress(element, width, ctx);
  if (tag === "CircularProgress" || classes.includes("loading")) return renderSpinner(element, width, ctx);
  if (tag === "Skeleton" || classes.includes("skeleton")) return renderSkeleton(element, width, ctx);
  if (tag === "Divider" || tag === "hr" || (classes.includes("divider") && element.children.every((child) => child.kind !== "element")))
    return renderDivider(element, width, ctx);
  if (tag === "Tabs" || classes.includes("tabs")) return renderTabs(element, width, ctx);
  if (tag === "Tab" || classes.includes("tab")) return renderTab(element, width, ctx);
  if (tag === "CardHeader") return renderCardHeader(element, width, ctx);
  if (tag === "ListItemText") return renderListItemText(element, width, ctx);
  if (tag === "TableRow" || tag === "tr") return renderTableRow(element, width, ctx);
  if (tag === "TableHead" || tag === "thead")
    return renderContainer(element, width, ctx, {
      name: "Table head",
      dir: "column",
      gap: 0,
      fill: ctx.inTableHead ? undefined : ctx.theme.subtle,
      childContext: { inTableHead: true },
    });

  const semantic = semanticContainer(element, ctx);
  if (semantic) return renderContainer(element, width, ctx, semantic);

  const icon = elementIconName(element);
  if (icon) {
    const style = boxStyleOf(element, ctx);
    if (style.hidden) return null;
    const size = Math.max(12, Math.round(style.height ?? style.width ?? 24));
    const color = style.color ?? ctx.color ?? ctx.theme.text;
    return iconNode(humanize(icon), icon, size, color);
  }

  if (["svg", "path", "circle", "rect", "line", "polyline", "polygon", "g", "defs", "linearGradient", "style", "script", "template"].includes(tag)) return null;

  if (element.children.length === 0) {
    const style = boxStyleOf(element, ctx);
    if (style.hidden) return null;
    const label = stringAttrText(element, ctx, "label", "title", "text");
    if (label) return makeText(label, width, style.fontSize ?? 15, style.fontWeight ?? 400, style.color ?? ctx.color ?? ctx.theme.text, "left");
    return null;
  }
  return renderContainer(element, width, ctx, { name: element.tag ? humanize(element.tag) : "Group", dir: "column", gap: 8 });
}

function drawReactScreen(
  screen: ReactScreen,
  messages: Messages,
  size: { w: number; h: number },
  imageResolver?: (source: string) => string | null,
): DesignNode {
  const theme = THEMES[screen.framework];
  const ctx: RenderContext = {
    messages,
    values: screen.values,
    theme,
    framework: screen.framework,
    inTableHead: false,
    imageResolver,
    screenWidth: size.w,
    depth: 0,
  };
  const padding = size.w <= 480 ? 16 : 32;
  const width = Math.max(120, size.w - padding * 2);
  const layout = layoutColumn(screen.tree, width, ctx, { ...emptyStyle(), gap: 12 }, 12);
  const root = createNode("frame", {
    name: screen.name,
    x: 0,
    y: 0,
    w: size.w,
    h: Math.max(size.h, layout.height + padding * 2),
    fill: theme.background,
    radius: 0,
    children: [],
  });
  for (const child of layout.children) {
    child.x += padding;
    child.y += padding;
    root.children.push(child);
  }
  return root;
}

export { drawReactScreen };
