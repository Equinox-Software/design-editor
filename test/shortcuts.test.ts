import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createShortcutsSheet, SHORTCUT_GROUPS } from "../src/shortcuts.ts";

function setupDom(): void {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  (globalThis as unknown as { window: unknown }).window = window;
}
setupDom();

const overlay = (): Element | null => document.querySelector(".keys-backdrop");

describe("shortcut sheet", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  test("the catalog is grouped and every entry is labelled", () => {
    expect(SHORTCUT_GROUPS.length).toBeGreaterThan(3);
    for (const group of SHORTCUT_GROUPS) {
      expect(group.title).toBeTruthy();
      for (const shortcut of group.shortcuts) {
        expect(shortcut.keys).toBeTruthy();
        expect(shortcut.label).toBeTruthy();
      }
    }
  });

  test("opens with every group and row, and closes again", () => {
    const sheet = createShortcutsSheet();
    sheet.open();
    expect(overlay()).not.toBeNull();
    expect(document.querySelectorAll(".keys-group").length).toBe(SHORTCUT_GROUPS.length);
    const rows = SHORTCUT_GROUPS.reduce((sum, group) => sum + group.shortcuts.length, 0);
    expect(document.querySelectorAll(".keys-row").length).toBe(rows);
    sheet.close();
    expect(overlay()).toBeNull();
  });

  test("toggle opens and closes, and reopening does not stack", () => {
    const sheet = createShortcutsSheet();
    sheet.toggle();
    expect(overlay()).not.toBeNull();
    sheet.open();
    expect(document.querySelectorAll(".keys-backdrop").length).toBe(1);
    sheet.toggle();
    expect(overlay()).toBeNull();
  });

  test("Escape and the close button dismiss it", () => {
    const sheet = createShortcutsSheet();
    sheet.open();
    document.querySelector(".keys-close")?.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event("click"));
    expect(overlay()).toBeNull();

    sheet.open();
    document.querySelector(".keys-backdrop")?.dispatchEvent(
      new (globalThis as unknown as { window: Window }).window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(overlay()).toBeNull();
  });
});
