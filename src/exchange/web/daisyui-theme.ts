// The theme of a design for daisyUI 5 on Tailwind CSS 4, and how the code of a screen names its colors.

import { mix } from "../../core/product/theme.ts";
import { colorWithRole, type DesignTheme } from "./design-theme.ts";
import { kebabCase, rounded } from "./names.ts";
import { type ColorFamily, contentOn, solidHex, type ThemeColor } from "./theme-colors.ts";
import { commentText, cssBlock, rem } from "./theme-text.ts";

const BUILT_IN = {
  "base-100": { light: "oklch(100% 0 0)", dark: "oklch(25.33% 0.016 252.42)" },
  "base-200": { light: "oklch(98% 0 0)", dark: "oklch(23.26% 0.014 253.1)" },
  "base-300": { light: "oklch(95% 0 0)", dark: "oklch(21.15% 0.012 254.09)" },
  "base-content": { light: "oklch(21% 0.006 285.885)", dark: "oklch(97.807% 0.029 256.847)" },
  primary: { light: "oklch(45% 0.24 277.023)", dark: "oklch(58% 0.233 277.117)" },
  "primary-content": { light: "oklch(93% 0.034 272.788)", dark: "oklch(96% 0.018 272.314)" },
  secondary: { light: "oklch(65% 0.241 354.308)", dark: "oklch(65% 0.241 354.308)" },
  "secondary-content": { light: "oklch(94% 0.028 342.258)", dark: "oklch(94% 0.028 342.258)" },
  accent: { light: "oklch(77% 0.152 181.912)", dark: "oklch(77% 0.152 181.912)" },
  "accent-content": { light: "oklch(38% 0.063 188.416)", dark: "oklch(38% 0.063 188.416)" },
  neutral: { light: "oklch(14% 0.005 285.823)", dark: "oklch(14% 0.005 285.823)" },
  "neutral-content": { light: "oklch(92% 0.004 286.32)", dark: "oklch(92% 0.004 286.32)" },
  info: { light: "oklch(74% 0.16 232.661)", dark: "oklch(74% 0.16 232.661)" },
  "info-content": { light: "oklch(29% 0.066 243.157)", dark: "oklch(29% 0.066 243.157)" },
  success: { light: "oklch(76% 0.177 163.223)", dark: "oklch(76% 0.177 163.223)" },
  "success-content": { light: "oklch(37% 0.077 168.94)", dark: "oklch(37% 0.077 168.94)" },
  warning: { light: "oklch(82% 0.189 84.429)", dark: "oklch(82% 0.189 84.429)" },
  "warning-content": { light: "oklch(41% 0.112 45.904)", dark: "oklch(41% 0.112 45.904)" },
  error: { light: "oklch(71% 0.194 13.428)", dark: "oklch(71% 0.194 13.428)" },
  "error-content": { light: "oklch(27% 0.105 12.094)", dark: "oklch(27% 0.105 12.094)" },
} as const;
type DaisyColor = keyof typeof BUILT_IN;
const NAMES = Object.keys(BUILT_IN) as DaisyColor[];
const isDaisyColor = (name: string): name is DaisyColor => Object.hasOwn(BUILT_IN, name);
const FAMILIES: ColorFamily[] = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];

/** The names of daisyUI that a token of the design gives its color to. */
function namedColors(theme: DesignTheme): Map<DaisyColor, ThemeColor> {
  const named = new Map<DaisyColor, ThemeColor>();
  const add = (name: DaisyColor, color: ThemeColor | undefined): void => void (color && !named.has(name) && named.set(name, color));
  for (const color of theme.colors) if (isDaisyColor(color.key)) if (!color.role) add(color.key, color);
  for (const family of FAMILIES) {
    add(family, colorWithRole(theme, family));
    if (named.has(family)) add(`${family}-content`, colorWithRole(theme, `on-${family}`));
  }
  const surface = colorWithRole(theme, "surface");
  const background = colorWithRole(theme, "background");
  add("base-100", surface ?? background);
  if (surface) add("base-200", background);
  add("base-300", colorWithRole(theme, "line") ?? colorWithRole(theme, "raised"));
  add("base-content", colorWithRole(theme, "text"));
  return named;
}

/** Shades and text colors that follow from the tokens. */
function derivedColors(theme: DesignTheme, named: Map<DaisyColor, ThemeColor>): Map<DaisyColor, string> {
  const derived = new Map<DaisyColor, string>();
  const valueOf = (name: DaisyColor): string | undefined => named.get(name)?.value ?? derived.get(name);
  const add = (name: DaisyColor, value: string | null | undefined): void => void (value && !named.has(name) && derived.set(name, value));
  const base = solidHex(valueOf("base-100") ?? "");
  if (base) {
    add("base-content", contentOn(base));
    const ink = solidHex(valueOf("base-content") ?? "") ?? contentOn(base);
    add("base-200", mix(base, ink, 0.04));
    add("base-300", mix(base, ink, 0.1));
  }
  if (theme.mode === "light") add("neutral", named.get("base-content")?.value);
  for (const family of FAMILIES) {
    const color = valueOf(family);
    if (color) add(`${family}-content`, contentOn(color));
  }
  return derived;
}

/** What classes call each token: "primary" in "bg-primary". */
export function daisyNames(theme: DesignTheme): Map<string, string> {
  const names = new Map(theme.colors.map(({ token, key }) => [token, key]));
  for (const [name, { token }] of namedColors(theme)) names.set(token, name);
  return names;
}

export function daisyTheme(theme: DesignTheme): string {
  const { mode, radius, fontFamily, textStyles } = theme;
  const named = namedColors(theme);
  const derived = derivedColors(theme, named);
  const taken = new Set([...named.values()].map(({ token }) => token));
  const line = (name: DaisyColor, value: string): string => `--color-${name}: ${value};`;
  const own = NAMES.flatMap((name) => {
    const value = named.get(name)?.value ?? derived.get(name);
    return value === undefined ? [] : [line(name, value)];
  });
  const missing = NAMES.filter((name) => !named.has(name) && !derived.has(name));
  const plugin = cssBlock('@plugin "daisyui/theme"', [
    [`name: "${kebabCase(theme.name) || "design"}";`, "default: true;", `prefersdark: ${mode === "dark"};`, `color-scheme: ${mode};`],
    own,
    missing.length > 0 ? [`/* Not in the design: as in the ${mode} theme of daisyUI */`, ...missing.map((name) => line(name, BUILT_IN[name][mode]))] : [],
    [
      `--radius-selector: ${rem(radius.field ?? 8)};`,
      `--radius-field: ${rem(radius.field ?? 4)};`,
      `--radius-box: ${rem(radius.box ?? 8)};`,
      "--size-selector: 0.25rem;",
      "--size-field: 0.25rem;",
      "--border: 1px;",
      "--depth: 0;",
      "--noise: 0;",
    ],
  ]);
  const others = [
    theme.colors.filter(({ token }) => !taken.has(token)).map(({ key, value }) => `--color-${key}: ${value};`),
    [
      ...(fontFamily ? [`--font-sans: ${fontFamily};`] : []),
      ...textStyles.flatMap(({ role, size, weight, lineHeight }) => [
        `--text-${role}: ${rem(size)};`,
        `--text-${role}--line-height: ${rounded(lineHeight)};`,
        `--text-${role}--font-weight: ${weight};`,
      ]),
    ],
  ];
  const sections = [
    `/* ${commentText(theme.name)}: colors, typography and corners of the design.\n   Belongs below @import "tailwindcss" and @plugin "daisyui". */`,
    plugin,
    ...(others.some((lines) => lines.length > 0) ? [cssBlock("@theme", others)] : []),
  ];
  return `${sections.join("\n\n")}\n`;
}
