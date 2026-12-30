import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import type { SettingsSources } from "../../src/features/settings/settings-sections.ts";
import { createSettingsView } from "../../src/features/settings/settings-view.ts";
import { DEFAULT_SETTINGS, type Settings } from "../../src/features/settings/settings.ts";

const window = new Window();
Object.assign(globalThis, { document: window.document, window, Event: window.Event, CSS: window.CSS });

function setup(initial: Partial<Settings> = {}, sources: SettingsSources = {}) {
  let current: Settings = { ...DEFAULT_SETTINGS, ...initial };
  document.body.replaceChildren();
  const container = document.createElement("div");
  document.body.append(container);
  const view = createSettingsView(
    container,
    () => current,
    (next) => void (current = next),
    sources,
  );
  view.render();
  const all = <T extends HTMLElement>(selector: string): T[] => [...container.querySelectorAll<T>(selector)];
  const field = (label: string): HTMLInputElement => container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  const undo = (label: string): HTMLButtonElement => container.querySelector<HTMLButtonElement>(`button[aria-label="Reset “${label}”"]`)!;
  const button = (text: string): HTMLButtonElement =>
    all<HTMLButtonElement>("button").find((entry) => (entry.getAttribute("aria-label") ?? entry.textContent) === text)!;
  const search = (text: string): void => {
    const input = container.querySelector<HTMLInputElement>(".settings-search")!;
    input.value = text;
    input.dispatchEvent(new Event("input"));
  };
  return {
    container,
    view,
    field,
    undo,
    button,
    search,
    nav: () => all<HTMLButtonElement>(".settings-nav-btn"),
    sections: () => all(".settings-section").map((section) => section.dataset.section),
    names: () => all(".settings-name").map((name) => name.textContent),
    get: () => current,
  };
}

const press = (target: Element, key: string): boolean =>
  target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }) as unknown as Event);

function choose(input: HTMLInputElement, value: string | boolean): void {
  if (typeof value === "boolean") input.checked = value;
  else input.value = value;
  input.dispatchEvent(new Event("change"));
}

describe("the settings page", () => {
  test("shows all sections at once, listed beside them in the same order", () => {
    const { sections, nav } = setup({}, { links: () => ({ docs() {} }) });
    expect(sections()).toEqual(["general", "canvas", "saving", "help"]);
    expect(nav().map((entry) => entry.dataset.target)).toEqual(sections());
    expect(nav().map((entry) => entry.hasAttribute("aria-current"))).toEqual([true, false, false, false]);
  });

  test("the project of the open design comes first, under its name", () => {
    const { sections, nav, names } = setup({}, { project: () => ({ name: "shop", look: null, setLook() {} }) });
    expect(sections()[0]).toBe("project");
    expect(nav()[0].textContent).toBe("shop");
    expect(names()[0]).toBe("Component look");
  });

  test("a project opened later is marked too, as long as the page was not scrolled", () => {
    let project: ReturnType<NonNullable<SettingsSources["project"]>> = null;
    const { view, nav } = setup({}, { project: () => project });
    project = { name: "shop", look: null, setLook() {} };
    view.render();
    expect(nav()[0].getAttribute("aria-current")).toBe("true");
    expect(nav()[0].textContent).toBe("shop");
  });

  test("choosing a section marks it and keeps the focus in the list", () => {
    const { nav } = setup();
    nav()[1].focus();
    nav()[1].click();
    expect(nav().findIndex((entry) => entry.getAttribute("aria-current") === "true")).toBe(1);
    expect(document.activeElement).toBe(nav()[1]);
  });

  test("arrow keys move through the list and around its ends", () => {
    const { nav } = setup();
    nav()[0].focus();
    press(nav()[0], "ArrowDown");
    expect(document.activeElement).toBe(nav()[1]);
    press(nav()[1], "End");
    expect(document.activeElement).toBe(nav().at(-1)!);
    press(nav().at(-1)!, "ArrowDown");
    expect(document.activeElement).toBe(nav()[0]);
    press(nav()[0], "ArrowUp");
    expect(document.activeElement).toBe(nav().at(-1)!);
  });
});

describe("the search", () => {
  test("keeps only what matches in names, hints and section titles", () => {
    const { search, names, sections, nav } = setup();
    search("snap edges");
    expect(names()).toContain("Snap to edges");
    expect(sections()).toEqual(["canvas"]);
    expect(nav()).toHaveLength(1);
    search("saving");
    expect(names()).toContain("Save automatically");
  });

  test("says when nothing matches, and brings everything back", () => {
    const { search, container, sections, button } = setup();
    search("zzz");
    expect(container.querySelector(".settings-empty")?.textContent).toContain("No setting matches “zzz”.");
    button("Clear search").click();
    expect(sections()).toHaveLength(3);
  });

  test("Escape empties the search first and closes the page only after that", () => {
    const { search, container } = setup();
    let closes = 0;
    container.addEventListener("keydown", () => void (closes += 1));
    const input = container.querySelector<HTMLInputElement>(".settings-search")!;
    search("grid");
    press(input, "Escape");
    expect([input.value, closes]).toEqual(["", 0]);
    press(input, "Escape");
    expect(closes).toBe(1);
  });
});

describe("changing settings", () => {
  test("numbers stay within their limits, and a changed one can be put back", () => {
    const { field, undo, get } = setup();
    expect(undo("Move layers by").hidden).toBe(true);
    choose(field("Move layers by"), "9999");
    expect(get().nudge).toBe(100);
    expect(field("Move layers by").value).toBe("100");
    expect(undo("Move layers by").hidden).toBe(false);
    undo("Move layers by").click();
    expect(get().nudge).toBe(DEFAULT_SETTINGS.nudge);
    expect(undo("Move layers by").hidden).toBe(true);
    expect(document.activeElement).toBe(field("Move layers by"));
  });

  test("what has no effect right now is switched off", () => {
    const { field } = setup();
    expect(field("Autosave interval").disabled).toBe(true);
    choose(field("Save automatically"), true);
    expect(field("Autosave interval").disabled).toBe(false);
    choose(field("Snap to centers"), false);
    expect(field("Snap distance").disabled).toBe(false);
    choose(field("Snap to edges"), false);
    expect(field("Snap distance").disabled).toBe(true);
  });

  test("everything is reset only after a question", async () => {
    const { button, get } = setup({ showGrid: false, autoSave: true });
    const answer = async (label: string): Promise<void> => {
      button("Reset all settings").click();
      const dialog = document.querySelector("dialog")!;
      [...dialog.querySelectorAll("button")].find((entry) => (entry.textContent || entry.getAttribute("aria-label")) === label)!.click();
      await Bun.sleep(0);
    };
    await answer("Close");
    expect(get().showGrid).toBe(false);
    await answer("Reset");
    expect(get()).toEqual(DEFAULT_SETTINGS);
    expect(button("Reset all settings").disabled).toBe(true);
  });

  test("drawing again keeps the search and the focus", () => {
    const { view, field, search, names } = setup();
    search("grid");
    field("Dot grid").focus();
    view.render();
    expect(document.activeElement).toBe(field("Dot grid"));
    expect(names()).toEqual(["Dot grid"]);
  });

  test("the language of screens from code is set in the theme panel", () => {
    const { view, get } = setup({ codeLanguage: "en" });
    const panel = document.createElement("div");
    view.renderCode(panel);
    const language = panel.querySelector("select")!;
    expect(language.value).toBe("en");
    language.value = "fr";
    language.dispatchEvent(new Event("change"));
    expect(get().codeLanguage).toBe("fr");
  });
});

describe("parts from elsewhere", () => {
  test("the theme is switched right on the page", () => {
    const chosen: string[] = [];
    const { button } = setup({}, { theme: () => ({ mode: "light", set: (mode) => void chosen.push(mode), customize: () => void chosen.push("colors") }) });
    expect(button("Light").getAttribute("aria-pressed")).toBe("true");
    button("Dark").click();
    button("Edit colors…").click();
    expect(chosen).toEqual(["dark", "colors"]);
  });

  test("help lists only what there is, so no news means no line for them", () => {
    let opened = "";
    const links = { docs: () => void (opened = "docs"), changelog: () => void (opened = "changelog") };
    const without = setup({}, { links: () => links });
    expect(without.names().slice(-2)).toEqual(["Documentation", "Changelog"]);
    without.container.querySelector<HTMLButtonElement>('[data-link="changelog"]')!.click();
    expect(opened).toBe("changelog");
    const withNews = setup({}, { links: () => ({ ...links, whatsNew() {} }) });
    expect(withNews.names()).toContain("What's new");
  });
});
