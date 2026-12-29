// The colors, sizes and radii of the component libraries, and what color names stand for.

import type { RenderContext, Theme } from "./context.ts";
import type { SourceFramework } from "./find.ts";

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
