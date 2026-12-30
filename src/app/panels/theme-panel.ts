// The panel for the theme of the editor and for the look of previews.

import {
  applyTheme,
  defaultTheme,
  isDark,
  loadTheme,
  parseThemeJson,
  saveTheme,
  themeJson,
  THEME_COLORS,
  type ThemeMode,
  type ThemeState,
} from "../../core/product/theme.ts";
import { createCodeField } from "../../features/code/code-field.ts";
import { say } from "../../ui/alert.ts";
import { $, isShown } from "../base/page.ts";
import { browserLocal } from "../base/storage.ts";
import { toast } from "../base/toast.ts";
import { m } from "../base/i18n.ts";
import { checkJson, formatJson } from "../../exchange/code/json-text.ts";

const COLOR_NAMES: Readonly<Record<string, () => string>> = {
  bg: m.app_theme_bg,
  surface: m.app_theme_surface,
  "surface-2": m.app_theme_surface_2,
  text: m.app_theme_text,
  muted: m.app_theme_muted,
  border: m.app_theme_border,
  accent: m.app_theme_accent,
  "accent-soft": m.app_theme_accent_soft,
  danger: m.app_theme_danger,
};

export interface StartTheme {
  state: ThemeState;
  /** Nothing explicit has been chosen, so the system can still flip it. */
  followsSystem: boolean;
}

const prefersDark = matchMedia("(prefers-color-scheme: dark)");

/**
 * The user's own theme, else the default of the company: a company-theme.json
 * next to index.html, which local files cannot fetch.
 */
export async function loadStartTheme(): Promise<StartTheme> {
  const saved = loadTheme(browserLocal);
  if (saved) return { state: saved, followsSystem: false };
  if (location.protocol !== "file:") {
    try {
      const response = await fetch("./company-theme.json");
      const company = response.ok ? parseThemeJson(await response.text()) : null;
      if (company) return { state: { ...company, mode: "custom" }, followsSystem: false };
    } catch {
      // no company default - keep the light/dark default
    }
  }
  return { state: defaultTheme(prefersDark.matches), followsSystem: true };
}

export interface ThemePanelHooks {
  /** Fills the part of the panel that shows the settings for code previews. */
  renderCode(host: HTMLElement): void;
  opened(): void;
  /** The theme is another one now. */
  changed(): void;
  /** Where the focus goes after Escape. */
  focusBehind(toggle: HTMLButtonElement): void;
}

export interface ThemePanel {
  element: HTMLElement;
  isOpen(): boolean;
  open(): void;
  close(): void;
  mode(): ThemeMode;
  setMode(mode: ThemeMode): void;
}

export function createThemePanel(start: StartTheme, hooks: ThemePanelHooks): ThemePanel {
  const themeToggle = $<HTMLButtonElement>("#theme-toggle");
  const themePanel = $("#theme-panel");
  const themeModes = $("#theme-modes");
  const themeColors = $("#theme-colors");
  const themeJsonInput = createCodeField($<HTMLTextAreaElement>("#theme-json"), { language: "json", check: checkJson, format: formatJson });
  const themeStatus = $("#theme-status");
  let { state: themeState, followsSystem } = start;

  prefersDark.addEventListener("change", (event) => {
    if (!followsSystem) return;
    themeState = defaultTheme(event.matches);
    applyTheme(document.documentElement, themeState);
    syncThemePanel();
    hooks.changed();
  });

  const themeColorInputs = new Map<string, HTMLInputElement>();
  for (const spec of THEME_COLORS) {
    const label = document.createElement("label");
    label.className =
      "flex items-center gap-1.5 text-xs text-muted min-w-0 [&_span]:flex-1 [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_input[type=color]]:w-6 [&_input[type=color]]:h-5 [&_input[type=color]]:p-0 [&_input[type=color]]:border [&_input[type=color]]:border-hairline [&_input[type=color]]:rounded-sm [&_input[type=color]]:bg-transparent [&_input[type=color]]:flex-none";
    const name = document.createElement("span");
    name.textContent = COLOR_NAMES[spec.key]?.() ?? spec.label;
    const input = document.createElement("input");
    input.type = "color";
    input.dataset.key = spec.key;
    input.setAttribute("aria-label", name.textContent);
    input.addEventListener("input", () => {
      themeState = { ...themeState, mode: "custom", colors: { ...themeState.colors, [spec.key]: input.value } };
      if (spec.key === "bg") themeState.base = isDark(input.value) ? "dark" : "light";
      commitTheme();
    });
    label.append(name, input);
    themeColors.appendChild(label);
    themeColorInputs.set(spec.key, input);
  }

  function syncThemePanel(): void {
    themeColors.classList.toggle("hidden", themeState.mode !== "custom");
    for (const button of themeModes.querySelectorAll<HTMLButtonElement>("button")) {
      const active = button.dataset.mode === themeState.mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    const computed = getComputedStyle(document.documentElement);
    for (const [key, input] of themeColorInputs) {
      const value = themeState.colors[key] ?? computed.getPropertyValue(`--${key}`).trim();
      if (/^#[0-9a-f]{6}$/i.test(value) && document.activeElement !== input) input.value = value;
    }
    if (document.activeElement !== themeJsonInput.element) themeJsonInput.value = themeJson(themeState);
  }

  function commitTheme(): void {
    followsSystem = false;
    applyTheme(document.documentElement, themeState);
    saveTheme(browserLocal, themeState);
    syncThemePanel();
    hooks.changed();
  }

  const setMode = (mode: ThemeMode): void => {
    themeState = { ...themeState, mode };
    if (mode === "custom" && Object.keys(themeState.colors).length === 0) {
      // Start the custom theme from whatever is on screen right now.
      const computed = getComputedStyle(document.documentElement);
      const colors: Record<string, string> = {};
      for (const spec of THEME_COLORS) {
        const value = computed.getPropertyValue(`--${spec.key}`).trim();
        if (/^#[0-9a-f]{6}$/i.test(value)) colors[spec.key] = value;
      }
      themeState = { ...themeState, colors };
    }
    commitTheme();
  };
  for (const button of themeModes.querySelectorAll<HTMLButtonElement>("button"))
    button.addEventListener("click", () => setMode(button.dataset.mode as ThemeMode));

  const close = (): void => {
    themePanel.classList.add("hidden");
    themeToggle.setAttribute("aria-expanded", "false");
  };

  const open = (): void => {
    themePanel.classList.remove("hidden");
    themeToggle.setAttribute("aria-expanded", "true");
    hooks.renderCode($("#theme-code"));
    syncThemePanel();
    hooks.opened();
  };

  themeToggle.addEventListener("click", () => (isShown(themePanel) ? close() : open()));
  $<HTMLButtonElement>("#theme-close").addEventListener("click", close);
  themePanel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    // One Escape closes one thing: the preview behind the panel stays open.
    event.stopPropagation();
    close();
    hooks.focusBehind(themeToggle);
  });

  $<HTMLButtonElement>("#theme-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(themeJson(themeState));
      toast(m.app_theme_copied(), "success");
    } catch {
      toast(m.app_theme_not_copied(), "error");
    }
  });

  $<HTMLButtonElement>("#theme-reset").addEventListener("click", () => {
    themeState = defaultTheme(false);
    commitTheme();
  });

  themeJsonInput.element.addEventListener("input", () => {
    say(themeStatus, "");
  });

  $<HTMLButtonElement>("#theme-apply").addEventListener("click", () => {
    const parsed = parseThemeJson(themeJsonInput.value);
    if (!parsed) {
      say(themeStatus, m.app_theme_invalid({ example: '{"colors":{"bg":"#…"}}' }), "error");
      return;
    }
    say(themeStatus, "");
    themeState = parsed;
    commitTheme();
    toast(m.app_theme_applied(), "success");
  });

  applyTheme(document.documentElement, themeState);
  syncThemePanel();

  return { element: themePanel, isOpen: () => isShown(themePanel), open, close, mode: () => themeState.mode, setMode };
}
