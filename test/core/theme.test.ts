import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import {
  applyTheme,
  defaultTheme,
  deriveCustom,
  isDark,
  loadTheme,
  luminance,
  mix,
  parseHex,
  parseThemeJson,
  parseThemeState,
  readableOn,
  saveTheme,
  themeJson,
  THEME_COLORS,
  THEME_VARS,
  type ThemeState,
} from "../../src/core/theme.ts";

const LIGHT_BASE = {
  bg: "#eceae4",
  surface: "#faf9f6",
  "surface-2": "#f0eee7",
  text: "#1b1b1a",
  muted: "#85827a",
  border: "#dcd9d0",
  accent: "#4f6bf0",
  "accent-soft": "#e6e9fc",
  danger: "#bf4438",
};

const DARK_BASE = {
  ...LIGHT_BASE,
  bg: "#17181c",
  surface: "#1f2026",
  "surface-2": "#272930",
  text: "#ecebe6",
  muted: "#9d9a93",
  border: "#34363f",
  accent: "#91a3ff",
  "accent-soft": "#2a2f4d",
  danger: "#ff8f80",
};

describe("color math", () => {
  test("parseHex normalizes and rejects", () => {
    expect(parseHex("#ABC")).toBe("#aabbcc");
    expect(parseHex(" #4F6BF0 ")).toBe("#4f6bf0");
    expect(parseHex("#12345")).toBeNull();
    expect(parseHex("blue")).toBeNull();
    expect(parseHex(42)).toBeNull();
  });

  test("mix blends toward the second color and clamps", () => {
    expect(mix("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mix("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#000000", "#ffffff", 5)).toBe("#ffffff"); // clamped
  });

  test("luminance and readability follow contrast", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBe(1);
    expect(isDark("#17181c")).toBe(true);
    expect(isDark("#eceae4")).toBe(false);
    expect(readableOn("#1b1b1a")).toBe("#ffffff");
    expect(readableOn("#ecebe6")).toBe("#141412");
    expect(readableOn("#4f6bf0")).toBe("#ffffff"); // the light accent keeps white
    expect(readableOn("#91a3ff")).toBe("#141412"); // a pale accent gets dark text
  });
});

describe("deriveCustom", () => {
  test("sets every variable, core colors first", () => {
    const vars = deriveCustom(LIGHT_BASE, { bg: "#f4f1ea", accent: "#aa3355" });
    for (const variable of THEME_VARS) expect(vars[variable]).toBeString();
    expect(vars["--bg"]).toBe("#f4f1ea");
    expect(vars["--accent"]).toBe("#aa3355");
    expect(vars["--surface"]).toBe("#faf9f6"); // from the base
    expect(vars["--on-accent"]).toBe(readableOn("#aa3355"));
  });

  test("a dark background derives a dark chrome", () => {
    const vars = deriveCustom(DARK_BASE, {});
    expect(vars["--bg"]).toBe("#17181c");
    expect(vars["--on-text"]).toBe("#141412");
    expect(vars["--hairline"]).toContain("255");
    expect(vars["--shadow-island"]).toContain("rgba(0, 0, 0");
  });

  test("a light background keeps the light chrome", () => {
    const vars = deriveCustom(LIGHT_BASE, {});
    expect(vars["--on-text"]).toBe("#ffffff");
    expect(vars["--hairline"]).toBe("rgba(0, 0, 0, 0.14)");
    expect(vars["--warning"]).toBe("#8a5d0f");
  });

  test("invalid overrides fall back to the base", () => {
    const vars = deriveCustom(LIGHT_BASE, { bg: "not-a-color", text: "#112233" });
    expect(vars["--bg"]).toBe("#eceae4");
    expect(vars["--text"]).toBe("#112233");
  });
});

describe("theme state", () => {
  test("parses a company JSON with colors, base and mode", () => {
    expect(parseThemeState({ mode: "custom", base: "dark", colors: { bg: "#101010", accent: "#ff0000" } })).toEqual({
      mode: "custom",
      base: "dark",
      colors: { bg: "#101010", accent: "#ff0000" },
    });
  });

  test("a bare color map is a custom theme and infers its base", () => {
    expect(parseThemeState({ bg: "#111111", text: "#eeeeee" })).toEqual({
      mode: "custom",
      base: "dark",
      colors: { bg: "#111111", text: "#eeeeee" },
    });
  });

  test("rejects junk and ignores unknown keys", () => {
    expect(parseThemeState(null)).toBeNull();
    expect(parseThemeState("nope")).toBeNull();
    expect(parseThemeState({ colors: { nope: "#ffffff" } })).toBeNull();
    expect(parseThemeJson("{")).toBeNull();
    const parsed = parseThemeState({ colors: { bg: "#ffffff", bogus: "#000000" } });
    expect(parsed?.colors).toEqual({ bg: "#ffffff" });
  });

  test("defaults to light, or dark when the system prefers it", () => {
    expect(defaultTheme()).toMatchObject({ mode: "light", base: "light", colors: {} });
    expect(defaultTheme(true)).toMatchObject({ mode: "dark", base: "dark" });
  });

  test("JSON round-trips", () => {
    const state: ThemeState = { mode: "custom", base: "light", colors: { bg: "#f4f1ea", accent: "#aa3355" } };
    expect(parseThemeJson(themeJson(state))).toEqual(state);
  });

  test("storage failures fall back quietly for local files", () => {
    expect(loadTheme(null)).toBeNull();
    expect(() => saveTheme(null, defaultTheme(false))).not.toThrow();
    expect(
      loadTheme({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBeNull();
    expect(() =>
      saveTheme(
        {
          setItem: () => {
            throw new Error("quota");
          },
        },
        defaultTheme(false),
      ),
    ).not.toThrow();
  });

  test("storage round-trips", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    const state = defaultTheme(true);
    saveTheme(storage, state);
    expect(loadTheme(storage)).toEqual(state);
    expect(loadTheme({ getItem: () => null })).toBeNull();
  });
});

describe("applyTheme", () => {
  const window = new Window();
  const root = window.document.documentElement as unknown as HTMLElement;
  // happy-dom exposes getComputedStyle on the window; browsers have it global.
  (globalThis as unknown as { getComputedStyle: typeof window.getComputedStyle }).getComputedStyle = window.getComputedStyle.bind(window);

  test("light and dark switch the attribute and clear inline overrides", () => {
    root.style.setProperty("--bg", "#123456");
    applyTheme(root, defaultTheme(true));
    expect(root.dataset.theme).toBe("dark");
    expect(root.style.getPropertyValue("--bg")).toBe("");
    applyTheme(root, defaultTheme(false));
    expect(root.dataset.theme).toBe("light");
  });

  test("a custom theme applies derived variables inline", () => {
    const state: ThemeState = { mode: "custom", base: "light", colors: { bg: "#f4f1ea", accent: "#aa3355" } };
    applyTheme(root, state);
    expect(root.dataset.theme).toBe("light");
    expect(root.style.getPropertyValue("--bg")).toBe("#f4f1ea");
    expect(root.style.getPropertyValue("--accent")).toBe("#aa3355");
    expect(root.style.getPropertyValue("--on-accent")).toBeString();
    for (const { key } of THEME_COLORS) expect(THEME_VARS).toContain(`--${key}`);
  });

  test("a custom theme with a dark background switches to the dark base", () => {
    applyTheme(root, { mode: "custom", base: "light", colors: { bg: "#101014" } });
    expect(root.dataset.theme).toBe("dark");
  });
});
