// The theme of the editor: the one of this person, else of the company, else light or dark as the system.

import { readCompanyTheme } from "../../api/company-theme.ts";
import {
  applyTheme,
  defaultTheme,
  isDark,
  loadTheme,
  parseThemeJson,
  saveTheme,
  THEME_COLORS,
  type ThemeMode,
  type ThemeState,
} from "../../core/product/theme.ts";
import { browserLocal } from "../base/storage.ts";

export interface StartTheme {
  state: ThemeState;
  /** Nothing explicit has been chosen, so the system can still flip it. */
  followsSystem: boolean;
}

export interface Theme {
  state(): ThemeState;
  set(state: ThemeState): void;
  setMode(mode: ThemeMode): void;
  /** Makes the theme a custom one with another color. */
  setColor(key: string, color: string): void;
  onChange(listener: () => void): void;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const prefersDark = matchMedia("(prefers-color-scheme: dark)");

export async function loadStartTheme(): Promise<StartTheme> {
  const saved = loadTheme(browserLocal);
  if (saved) return { state: saved, followsSystem: false };
  const company = parseThemeJson((await readCompanyTheme()) ?? "");
  if (company) return { state: { ...company, mode: "custom" }, followsSystem: false };
  return { state: defaultTheme(prefersDark.matches), followsSystem: true };
}

/** The colors on screen right now that a color field can show. */
export function shownColors(): Record<string, string> {
  const computed = getComputedStyle(document.documentElement);
  return Object.fromEntries(THEME_COLORS.map(({ key }) => [key, computed.getPropertyValue(`--${key}`).trim()]).filter(([, color]) => HEX_COLOR.test(color)));
}

export function createTheme(start: StartTheme): Theme {
  let { state, followsSystem } = start;
  const listeners: Array<() => void> = [];

  const show = (next: ThemeState): void => {
    state = next;
    applyTheme(document.documentElement, state);
  };
  const tell = (): void => listeners.forEach((listener) => listener());
  const set = (next: ThemeState): void => {
    followsSystem = false;
    show(next);
    saveTheme(browserLocal, state);
    tell();
  };

  prefersDark.addEventListener("change", ({ matches }) => {
    if (!followsSystem) return;
    show(defaultTheme(matches));
    tell();
  });
  show(state);

  return {
    state: () => state,
    set,
    setMode(mode) {
      const isFirstCustom = mode === "custom" && Object.keys(state.colors).length === 0;
      set({ ...state, mode, ...(isFirstCustom ? { colors: shownColors() } : {}) });
    },
    setColor(key, color) {
      const base = key === "bg" ? { base: isDark(color) ? ("dark" as const) : ("light" as const) } : {};
      set({ ...state, ...base, mode: "custom", colors: { ...state.colors, [key]: color } });
    },
    onChange: (listener) => void listeners.push(listener),
  };
}
