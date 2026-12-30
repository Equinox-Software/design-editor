// App-chrome theming. Light and dark are CSS presets (styles.css); a custom
// theme is a set of company colors derived into every dependent variable and
// applied inline on <html>.
//
// Color values are "#rrggbb" strings. The math is pure; the functions that
// touch the document take an element.

export type ThemeMode = "light" | "dark" | "custom";

export interface ThemeColorSpec {
  /** CSS variable name without the leading `--`. */
  key: string;
  label: string;
}

/** The colors a company sets for a custom theme. */
export const THEME_COLORS: readonly ThemeColorSpec[] = [
  { key: "bg", label: "Background" },
  { key: "surface", label: "Surface" },
  { key: "surface-2", label: "Surface 2" },
  { key: "text", label: "Text" },
  { key: "muted", label: "Muted text" },
  { key: "border", label: "Border" },
  { key: "accent", label: "Accent" },
  { key: "accent-soft", label: "Accent soft" },
  { key: "danger", label: "Danger" },
];

export type ThemeColors = Record<string, string>;

export interface ThemeState {
  mode: ThemeMode;
  /** Preset the custom colors start from - also what the first paint uses. */
  base: "light" | "dark";
  colors: ThemeColors;
}

export const THEME_STORAGE_KEY = "slate.theme";

/** Variables a custom theme writes inline (the core colors plus derivatives). */
export const THEME_VARS: readonly string[] = [
  ...THEME_COLORS.map((spec) => `--${spec.key}`),
  "--on-text",
  "--on-accent",
  "--text-hover",
  "--border-strong",
  "--grid-dot",
  "--scroll-thumb",
  "--warning",
  "--pin-ring",
  "--hairline",
  "--handle",
  "--shadow-island",
  "--shadow-pin",
];

// ------------------------------------------------------------ color math

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Normalizes "#abc" / "#AABBCC" to "#aabbcc"; anything else is null. */
export function parseHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!HEX.test(trimmed)) return null;
  const body = trimmed.slice(1).toLowerCase();
  return `#${body.length === 3 ? [...body].map((char) => char + char).join("") : body}`;
}

export function channels(hex: string): [number, number, number] {
  const value = parseHex(hex) ?? "#000000";
  return [Number.parseInt(value.slice(1, 3), 16), Number.parseInt(value.slice(3, 5), 16), Number.parseInt(value.slice(5, 7), 16)];
}

function toHex(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, "0");
}

/** Blends `a` toward `b` by `amount` (0 = a, 1 = b). */
export function mix(a: string, b: string, amount: number): string {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const t = Math.min(1, Math.max(0, amount));
  return `#${toHex(ar + (br - ar) * t)}${toHex(ag + (bg - ag) * t)}${toHex(ab + (bb - ab) * t)}`;
}

/** WCAG relative luminance (0 = black, 1 = white). */
export function luminance(hex: string): number {
  const channel = (value: number): number => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = channels(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function isDark(hex: string): boolean {
  return luminance(hex) < 0.3;
}

/**
 * "#141412" or "#ffffff" - whichever reads better on `hex`. The threshold is
 * tuned so the light accent keeps white and a pale accent gets dark text.
 */
export function readableOn(hex: string): string {
  return luminance(hex) > 0.35 ? "#141412" : "#ffffff";
}

// ------------------------------------------------------------ custom themes

/**
 * Derives every dependent variable from a base preset's colors and the
 * company's overrides: contrast colors, hover shades, grid dots, shadows.
 */
export function deriveCustom(base: ThemeColors, colors: ThemeColors): ThemeColors {
  const core: ThemeColors = {};
  for (const { key } of THEME_COLORS) {
    const value = parseHex(colors[key]) ?? parseHex(base[key]);
    if (value) core[key] = value;
  }
  const bg = core.bg ?? "#eceae4";
  const text = core.text ?? "#1b1b1a";
  const surface = core.surface ?? "#faf9f6";
  const accent = core.accent ?? "#3f57d4";
  const border = core.border ?? "#dcd9d0";
  const dark = isDark(bg);

  const vars: ThemeColors = {};
  for (const [key, value] of Object.entries(core)) vars[`--${key}`] = value;
  vars["--on-text"] = readableOn(text);
  vars["--on-accent"] = readableOn(accent);
  vars["--text-hover"] = mix(text, bg, 0.25);
  vars["--border-strong"] = mix(border, text, 0.2);
  vars["--grid-dot"] = mix(bg, text, 0.14);
  vars["--scroll-thumb"] = mix(bg, text, 0.14);
  vars["--warning"] = dark ? "#e2b45c" : "#8a5d0f";
  vars["--pin-ring"] = surface;
  vars["--hairline"] = dark ? "rgba(255, 255, 255, 0.16)" : "rgba(0, 0, 0, 0.14)";
  vars["--handle"] = dark ? "#14151f" : "#ffffff";
  vars["--shadow-island"] = dark
    ? "0 1px 2px rgba(0, 0, 0, 0.4), 0 10px 30px rgba(0, 0, 0, 0.5)"
    : "0 1px 2px rgba(20, 20, 18, 0.05), 0 10px 30px rgba(20, 20, 18, 0.07)";
  vars["--shadow-pin"] = dark ? "0 1px 4px rgba(0, 0, 0, 0.55)" : "0 1px 4px rgba(20, 20, 18, 0.25)";
  return vars;
}

// ------------------------------------------------------------ state and storage

export function defaultTheme(prefersDark = false): ThemeState {
  return { mode: prefersDark ? "dark" : "light", base: prefersDark ? "dark" : "light", colors: {} };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Reads a theme from JSON: `{ mode?, base?, colors }` or a bare color map. */
export function parseThemeState(value: unknown): ThemeState | null {
  if (typeof value === "string") {
    try {
      return parseThemeState(JSON.parse(value) as unknown);
    } catch {
      return null;
    }
  }
  if (!isObject(value)) return null;
  const source = isObject(value.colors) ? value.colors : value;
  const colors: ThemeColors = {};
  for (const { key } of THEME_COLORS) {
    const hex = parseHex(source[key]);
    if (hex) colors[key] = hex;
  }
  const hasColors = Object.keys(colors).length > 0;
  const mode = value.mode === "light" || value.mode === "dark" || value.mode === "custom" ? value.mode : hasColors ? "custom" : null;
  if (!mode) return null;
  const base = colors.bg && isDark(colors.bg) ? "dark" : value.base === "dark" ? "dark" : "light";
  return { mode, base, colors };
}

export function parseThemeJson(text: string): ThemeState | null {
  try {
    return parseThemeState(JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

/** The shareable company theme JSON (core colors only - the rest is derived). */
export function themeJson(state: ThemeState): string {
  return JSON.stringify({ mode: state.mode, base: state.base, colors: state.colors }, null, 2);
}

export function loadTheme(storage: Pick<Storage, "getItem"> | null): ThemeState | null {
  try {
    const raw = storage?.getItem(THEME_STORAGE_KEY);
    return raw ? parseThemeJson(raw) : null;
  } catch {
    return null;
  }
}

export function saveTheme(storage: Pick<Storage, "setItem"> | null, state: ThemeState): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, themeJson(state));
  } catch {
    // Storage may be full or unavailable (for example from a local file).
  }
}

// ------------------------------------------------------------ applying

/**
 * Applies a theme to the root element: the mode as `data-theme`, and for a
 * custom theme every derived variable inline. Reading the base preset's
 * colors needs a live DOM, so the pure part is `deriveCustom`.
 */
export function applyTheme(root: HTMLElement, state: ThemeState): void {
  for (const variable of THEME_VARS) root.style.removeProperty(variable);
  // For a custom theme the background decides which preset feeds the
  // variables the company did not set (shadows, hairlines, ...).
  const bg = parseHex(state.colors.bg);
  const effectiveBase = bg ? (isDark(bg) ? "dark" : "light") : state.base;
  root.dataset.theme = state.mode === "custom" ? effectiveBase : state.mode;
  if (state.mode !== "custom") return;

  const computed = getComputedStyle(root);
  const base: ThemeColors = {};
  for (const { key } of THEME_COLORS) base[key] = computed.getPropertyValue(`--${key}`).trim();
  for (const [variable, value] of Object.entries(deriveCustom(base, state.colors))) {
    root.style.setProperty(variable, value);
  }
}
