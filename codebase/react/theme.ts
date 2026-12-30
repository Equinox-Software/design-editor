// Colors and sizes of the component libraries.

import type { BoxShadow } from "../../src/core/design/model.ts";
import type { SourceFramework } from "./find.ts";

export interface Theme {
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

export const THEMES: Record<SourceFramework, Theme> = {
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

type ThemeColor = Exclude<{ [Key in keyof Theme]: Theme[Key] extends string ? Key : never }[keyof Theme], "framework">;

/** The names MUI and daisyUI have for the colors of a theme. */
const THEME_COLORS: Record<string, ThemeColor> = {
  primary: "primary",
  "primary.main": "primary",
  "primary.contrastText": "onPrimary",
  secondary: "secondary",
  "secondary.main": "secondary",
  error: "error",
  danger: "error",
  "error.main": "error",
  warning: "warning",
  "warning.main": "warning",
  success: "success",
  "success.main": "success",
  info: "info",
  "info.main": "info",
  neutral: "text",
  "text.primary": "text",
  "text.secondary": "muted",
  "text.disabled": "border",
  "background.paper": "surface",
  "background.default": "background",
  divider: "border",
  base: "surface",
  "base-100": "surface",
  "base-200": "subtle",
  "base-300": "border",
  "base-content": "text",
  accent: "secondary",
  "accent-content": "onPrimary",
  "primary-content": "onPrimary",
  "secondary-content": "onPrimary",
  "neutral-content": "onPrimary",
  "error-content": "onPrimary",
};

/** The color a name stands for; `color` is that of the text around it. */
export function resolveThemeColor(token: string | undefined, { theme, color }: { theme: Theme; color?: string }): string | undefined {
  const name = token?.trim().replace(/^["']|["']$/g, "");
  if (!name) return undefined;
  if (/^(?:#|rgba?\(|hsla?\()/.test(name)) return name;
  if (name === "inherit" || name === "currentColor") return color ?? theme.text;
  if (name === "transparent") return "none";
  if (Object.hasOwn(THEME_COLORS, name)) return theme[THEME_COLORS[name]];
  if (Object.hasOwn(NAMED_COLORS, name.toLowerCase())) return NAMED_COLORS[name.toLowerCase()];
  const gray = name.match(/^gray-(\d+)$/);
  return gray ? (GRAY_COLORS[gray[1]] ?? theme.muted) : undefined;
}
