// The color tokens of a design, and what each of them is for in a theme.

import type { DesignDoc } from "../../core/design/model.ts";
import { allTokens, resolveColor } from "../../core/design/tokens.ts";
import { channels, luminance, parseHex, readableOn } from "../../core/product/theme.ts";
import { camelCase, kebabCase, uniqueName } from "./names.ts";

const FAMILIES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"] as const;
export type ColorFamily = (typeof FAMILIES)[number];
export type ColorRole = ColorFamily | `on-${ColorFamily}` | "background" | "surface" | "raised" | "line" | "text" | "muted";

export interface ThemeColor {
  /** As in the design, without the "@". */
  token: string;
  /** For CSS: "on-accent". */
  key: string;
  /** For JavaScript: "onAccent". */
  property: string;
  /** The color itself, never a reference. */
  value: string;
  /** The token it takes its color from. */
  source?: string;
  role?: ColorRole;
}

/** Names of tokens by what they are for, the clearest one first. */
const FAMILY_NAMES: Record<ColorFamily, string[]> = {
  primary: ["primary", "brand", "accent"],
  secondary: ["secondary"],
  accent: ["accent"],
  neutral: ["neutral"],
  info: ["info"],
  success: ["success", "positive"],
  warning: ["warning", "warn"],
  error: ["error", "danger", "destructive", "negative"],
};
const PLAIN_NAMES: Record<Exclude<ColorRole, ColorFamily | `on-${ColorFamily}`>, string[]> = {
  background: ["background", "bg", "base", "canvas", "page", "paper"],
  surface: ["surface", "card", "panel", "paper"],
  raised: ["raised", "surface2", "surfacevariant"],
  line: ["line", "border", "divider", "outline"],
  text: ["text", "ink", "foreground", "basecontent", "onsurface", "onbackground"],
  muted: ["muted", "mutedtext", "textmuted", "textsecondary", "secondarytext"],
};

/** Words an utility class of Tailwind CSS already uses after "text-", "bg-" or "border-". */
const RESERVED = [
  ..."xs sm base lg xl left center right justify start end wrap nowrap balance pretty ellipsis clip x y t r b l s e".split(" "),
  ..."solid dashed dotted double hidden none collapse separate fixed local scroll auto cover contain top bottom repeat".split(" "),
  ..."inherit current transparent black white h1 h2 h3 h4 h5 h6 body1 body2 subtitle1 subtitle2 caption".split(" "),
];

const plain = (name: string): string =>
  kebabCase(name)
    .replace(/^colou?r-/, "")
    .replaceAll("-", "");

/** Colors that are written into code as they are; anything else could be more than a color. */
const COLOR = /^(?:#[\da-f]{3,8}|[a-z]+|[a-z]{3,6}\([\d\sa-z.,%/+-]*\))$/i;
const MISSING = "#FF00AA";

/** The color behind a value of the design, safe to put into any code. */
export function colorOf(doc: DesignDoc, value: string): string {
  const color = resolveColor(doc, value.trim());
  return COLOR.test(color) ? color : MISSING;
}

/** The color as "#rrggbb" without its transparency, or null when it is written in another way. */
export const solidHex = (color: string): string | null => parseHex(color.length === 9 ? color.slice(0, 7) : color.length === 5 ? color.slice(0, 4) : color);

export const isDarkColor = (color: string): boolean => luminance(solidHex(color) ?? "#FFFFFF") < 0.18;

/** Dark or white, whichever reads better on the color. */
export const contentOn = (color: string): string => readableOn(solidHex(color) ?? "#FFFFFF").toUpperCase();

const SEVERITIES = [
  [20, "error"],
  [75, "warning"],
  [170, "success"],
  [270, "info"],
  [360, "error"],
] as const;

/** What a colored message is about, by its hue; null for greys. */
export function severityOf(color: string): (typeof SEVERITIES)[number][1] | null {
  const [r, g, b] = channels(solidHex(color) ?? "#000000");
  const most = Math.max(r, g, b);
  const range = most - Math.min(r, g, b);
  if (range < 10) return null;
  const sixth = most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return SEVERITIES.find(([end]) => sixth * 60 <= end)![1];
}

function rolesOf(names: string[]): Map<string, ColorRole> {
  const byName = new Map<string, string>();
  for (const name of names) if (!byName.has(plain(name))) byName.set(plain(name), name);
  const roles = new Map<string, ColorRole>();
  const assign = (role: ColorRole, candidates: string[]): string | undefined => {
    const found = candidates.map((candidate) => byName.get(candidate)).find((name) => name !== undefined && !roles.has(name));
    if (found !== undefined) roles.set(found, role);
    return found;
  };
  for (const family of FAMILIES) {
    const token = assign(family, FAMILY_NAMES[family]);
    const base = token === undefined ? family : plain(token);
    assign(`on-${family}`, [`on${base}`, `${base}content`, `${base}contrast`, `${base}contrasttext`, `${base}foreground`]);
  }
  for (const [role, candidates] of Object.entries(PLAIN_NAMES)) assign(role as ColorRole, candidates);
  return roles;
}

export function themeColors(doc: DesignDoc): ThemeColor[] {
  const tokens = allTokens(doc);
  const names = Object.keys(tokens).sort();
  const roles = rolesOf(names);
  const keys = new Set(RESERVED);
  const properties = new Set<string>();
  return names.map((token) => {
    const value = tokens[token].trim();
    const source = value.startsWith("@") && tokens[value.slice(1)] !== undefined ? value.slice(1) : undefined;
    const words = token.replace(/^colou?r[-_./]/i, "");
    const role = roles.get(token);
    return {
      token,
      key: uniqueName(kebabCase(words) || "color", keys, "-"),
      property: uniqueName(camelCase(words).replace(/^(?=\d)/, "color") || "color", properties),
      value: colorOf(doc, `@${token}`),
      ...(source === undefined ? {} : { source }),
      ...(role ? { role } : {}),
    };
  });
}
