import { describe, expect, test } from "bun:test";
import { DEFAULT_SETTINGS, loadSettings, readSettings, saveSettings } from "../../src/features/settings/settings.ts";

describe("settings", () => {
  test("only changes are stored, and read back", () => {
    let stored = "";
    saveSettings({ setItem: (_key, value) => void (stored = value) }, { ...DEFAULT_SETTINGS, autoSave: true, bigNudge: 8 });
    expect(JSON.parse(stored)).toEqual({ autoSave: true, bigNudge: 8 });
    expect(loadSettings({ getItem: () => stored })).toEqual({ ...DEFAULT_SETTINGS, autoSave: true, bigNudge: 8 });
  });

  test("broken or unknown values fall back to the defaults", () => {
    expect(loadSettings({ getItem: () => "{nope" })).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ snapDistance: "far", autoSave: 1, codeLanguage: "../de", other: true })).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ snapDistance: 100000 }).snapDistance).toBeLessThan(1000);
  });

  test("the autosave interval is kept in a sensible range", () => {
    expect(readSettings({ autoSave: true, autoSaveInterval: 15 })).toMatchObject({ autoSave: true, autoSaveInterval: 15 });
    expect(readSettings({ autoSaveInterval: 0 }).autoSaveInterval).toBe(DEFAULT_SETTINGS.autoSaveInterval);
    expect(readSettings({ autoSaveInterval: 100000 }).autoSaveInterval).toBe(DEFAULT_SETTINGS.autoSaveInterval);
    expect(readSettings({ autoSaveInterval: "5" }).autoSaveInterval).toBe(DEFAULT_SETTINGS.autoSaveInterval);
  });

  test("storage failures fall back quietly for local files", () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(null, { ...DEFAULT_SETTINGS, autoSave: true })).not.toThrow();
    expect(
      loadSettings({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toEqual(DEFAULT_SETTINGS);
    expect(() =>
      saveSettings(
        {
          setItem: () => {
            throw new Error("quota");
          },
        },
        { ...DEFAULT_SETTINGS, autoSave: true },
      ),
    ).not.toThrow();
  });
});
