// The panel for the theme of the editor and for the look of previews.

import { defaultTheme, parseThemeJson, themeJson, THEME_COLORS, type ThemeMode } from "../../core/product/theme.ts";
import { checkJson, formatJson } from "../../exchange/code/json-text.ts";
import { createCodeField } from "../../features/code/code-field.ts";
import { say } from "../../ui/alert.ts";
import { el } from "../../ui/dom.ts";
import { m } from "../base/i18n.ts";
import { $, isShown } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import { shownColors, type Theme } from "../settings/theme.ts";

export interface ThemePanelHooks {
  /** Fills the part of the panel that shows the settings for code previews. */
  renderCode(host: HTMLElement): void;
  opened(): void;
  /** Where the focus goes after Escape. */
  focusBehind(toggle: HTMLButtonElement): void;
}

export interface ThemePanel {
  element: HTMLElement;
  isOpen(): boolean;
  open(): void;
  close(): void;
}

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

const COLOR_LABEL = "flex items-center gap-1.5 text-xs text-muted min-w-0";
const COLOR_INPUT = "w-6 h-5 p-0 border border-hairline rounded-sm bg-transparent flex-none";

/** A field for each color; the result brings them up to date. */
function createColorFields(theme: Theme, container: HTMLElement): () => void {
  const inputs = THEME_COLORS.map(({ key, label: usual }) => {
    const name = COLOR_NAMES[key]?.() ?? usual;
    const input = el("input", COLOR_INPUT);
    input.type = "color";
    input.dataset.key = key;
    input.setAttribute("aria-label", name);
    input.addEventListener("input", () => theme.setColor(key, input.value));
    const label = el("label", COLOR_LABEL);
    label.append(el("span", "flex-1 truncate", name), input);
    container.append(label);
    return { key, input };
  });
  return () => {
    const { mode, colors } = theme.state();
    const values = { ...shownColors(), ...colors };
    container.classList.toggle("hidden", mode !== "custom");
    for (const { key, input } of inputs) if (values[key] && document.activeElement !== input) input.value = values[key];
  };
}

/** The choice between light, dark and custom; the result brings it up to date. */
function createModeButtons(theme: Theme, container: HTMLElement): () => void {
  const buttons = [...container.querySelectorAll<HTMLButtonElement>("button")];
  for (const button of buttons) button.addEventListener("click", () => theme.setMode(button.dataset.mode as ThemeMode));
  return () => {
    for (const button of buttons) {
      const isActive = button.dataset.mode === theme.state().mode;
      button.classList.toggle("active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    }
  };
}

/** The theme as JSON, to copy and to apply; the result brings it up to date. */
function createJsonPart(theme: Theme): () => void {
  const field = createCodeField($<HTMLTextAreaElement>("#theme-json"), { language: "json", check: checkJson, format: formatJson });
  const status = $("#theme-status");
  field.element.addEventListener("input", () => say(status, ""));

  $("#theme-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(themeJson(theme.state()));
      toast(m.app_theme_copied(), "success");
    } catch {
      toast(m.app_theme_not_copied(), "error");
    }
  });
  $("#theme-apply").addEventListener("click", () => {
    const parsed = parseThemeJson(field.value);
    if (!parsed) return say(status, m.app_theme_invalid({ example: '{"colors":{"bg":"#…"}}' }), "error");
    say(status, "");
    theme.set(parsed);
    toast(m.app_theme_applied(), "success");
  });

  return () => {
    if (document.activeElement !== field.element) field.value = themeJson(theme.state());
  };
}

export function createThemePanel(theme: Theme, hooks: ThemePanelHooks): ThemePanel {
  const panel = $("#theme-panel");
  const toggle = $<HTMLButtonElement>("#theme-toggle");
  const parts = [createColorFields(theme, $("#theme-colors")), createModeButtons(theme, $("#theme-modes")), createJsonPart(theme)];
  const render = (): void => parts.forEach((part) => part());

  const close = (): void => {
    panel.classList.add("hidden");
    toggle.setAttribute("aria-expanded", "false");
  };
  const open = (): void => {
    panel.classList.remove("hidden");
    toggle.setAttribute("aria-expanded", "true");
    hooks.renderCode($("#theme-code"));
    render();
    hooks.opened();
  };

  toggle.addEventListener("click", () => (isShown(panel) ? close() : open()));
  $("#theme-close").addEventListener("click", close);
  $("#theme-reset").addEventListener("click", () => theme.set(defaultTheme(false)));
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    // One Escape closes one thing: the preview behind the panel stays open.
    event.stopPropagation();
    close();
    hooks.focusBehind(toggle);
  });
  theme.onChange(render);
  render();

  return { element: panel, isOpen: () => isShown(panel), open, close };
}
