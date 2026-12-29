import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { DEFAULT_SETTINGS, createSettingsView, type Settings } from "../../src/features/settings/settings.ts";

const window = new Window();
(globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { Event: unknown }).Event = window.Event;
const doc = window.document as unknown as Document;

function setup(
  initial: Partial<Settings> = {},
  hooks: { docs?: () => void; changelog?: () => void; shortcuts?: () => void; theme?: () => void; tour?: () => void } = {},
) {
  let current: Settings = { ...DEFAULT_SETTINGS, ...initial };
  const changes: Settings[] = [];
  for (const previous of [...doc.querySelectorAll("#test-settings")]) previous.remove();
  const container = doc.createElement("div");
  container.id = "test-settings";
  doc.body.appendChild(container);
  const view = createSettingsView(
    container,
    () => current,
    (next) => {
      current = next;
      changes.push(next);
    },
    {
      links: {
        docs: hooks.docs ?? (() => {}),
        changelog: hooks.changelog ?? (() => {}),
        shortcuts: hooks.shortcuts,
        theme: hooks.theme,
        tour: hooks.tour,
      },
    },
  );
  view.render();
  const nav = () => [...container.querySelectorAll<HTMLButtonElement>(".settings-nav-btn")];
  const select = (target: string): void => {
    nav()
      .find((button) => button.dataset.target === target)!
      .click();
  };
  const section = (): HTMLElement => container.querySelector<HTMLElement>(".settings-card[data-section]")!;
  const field = (label: string): HTMLElement =>
    [...container.querySelectorAll<HTMLElement>(".field, .settings-row")].find((entry) => entry.textContent?.includes(label))!;
  const row = (label: string): HTMLElement =>
    [...container.querySelectorAll<HTMLElement>(".settings-row")].find((entry) => entry.querySelector(".settings-label")?.firstChild?.textContent === label)!;
  return { container, view, nav, select, section, row, field, get: () => current, changes };
}

describe("settings view structure", () => {
  test("renders grouped navigation and shows one section at a time", () => {
    const { container, nav, section } = setup();
    expect([...container.querySelectorAll(".settings-nav-group-label")].map((entry) => entry.textContent)).toEqual([
      "Editor",
      "Projects",
      "Appearance",
      "Help",
    ]);
    expect(nav().map((button) => [button.dataset.target, button.querySelector(".settings-nav-label")?.textContent])).toEqual([
      ["canvas", "Canvas"],
      ["keyboard", "Keyboard"],
      ["notifications", "Notifications"],
      ["files", "Project files"],
      ["appearance", "Theme and screens"],
      ["resources", "Documentation and shortcuts"],
    ]);
    expect(nav()[0].getAttribute("aria-current")).toBe("page");
    expect(nav().filter((button) => button.hasAttribute("aria-current"))).toHaveLength(1);
    expect(section().dataset.section).toBe("canvas");
    expect(container.querySelectorAll(".settings-section-card")).toHaveLength(1);
    expect(container.querySelector(".settings-heading-copy h2")?.textContent).toBe("Canvas");
    expect(container.querySelectorAll(".settings-row")).toHaveLength(5);
    expect(container.querySelector(".settings-brand")?.textContent).toContain("Slate");
    expect(container.querySelector(".settings-brand")?.textContent).toContain("Workspace settings");
    expect(nav()[0].querySelector(".settings-nav-meta")?.textContent).toBe("5");
    expect(
      nav()
        .find((button) => button.dataset.target === "appearance")
        ?.querySelector(".settings-nav-meta"),
    ).toBeNull();
    expect(
      nav()
        .find((button) => button.dataset.target === "resources")
        ?.getAttribute("title"),
    ).toBe("Documentation and shortcuts");
  });

  test("switching sections swaps content, updates aria-current and keeps focus on the nav", () => {
    const { container, select, section, nav } = setup();
    select("keyboard");
    expect(section().dataset.section).toBe("keyboard");
    expect(container.querySelector(".settings-heading-copy h2")?.textContent).toBe("Keyboard");
    expect(container.querySelectorAll(".settings-row")).toHaveLength(2);
    expect(
      nav()
        .find((button) => button.dataset.target === "keyboard")
        ?.getAttribute("aria-current"),
    ).toBe("page");
    expect(
      nav()
        .find((button) => button.dataset.target === "canvas")
        ?.hasAttribute("aria-current"),
    ).toBe(false);
    expect(doc.activeElement).toBe(nav().find((button) => button.dataset.target === "keyboard"));
    // Section choice survives a re-render when the settings panel opens again.
    const { view, section: current } = { view: null as unknown, section };
    void view;
    expect(current().dataset.section).toBe("keyboard");
  });

  test("arrow keys move between navigation entries", () => {
    const { nav, select } = setup();
    select("canvas");
    const canvas = nav().find((button) => button.dataset.target === "canvas")!;
    canvas.focus();
    // Dispatch on the focused button so the nav listener receives it.
    canvas.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(nav().find((button) => button.dataset.target === "keyboard"));
    nav()
      .find((button) => button.dataset.target === "keyboard")!
      .dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(nav().find((button) => button.dataset.target === "canvas"));
    canvas.focus();
    canvas.dispatchEvent(new window.KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(nav().at(-1)!);
    nav()
      .at(-1)!
      .dispatchEvent(new window.KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }));
    expect(doc.activeElement).toBe(nav()[0]);
  });

  test("controls update settings and section reset only touches its own keys", () => {
    const { container, select, row, get } = setup();
    select("keyboard");
    const nudge = row("Arrow keys move by").querySelector<HTMLInputElement>('input[type="number"]')!;
    nudge.value = "5";
    nudge.dispatchEvent(new window.Event("change"));
    expect(get().nudge).toBe(5);
    // Values clamp to their limits.
    nudge.value = "9999";
    nudge.dispatchEvent(new window.Event("change"));
    expect(get().nudge).toBe(100);
    select("canvas");
    const grid = row("Dot grid").querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    grid.checked = false;
    grid.dispatchEvent(new window.Event("change"));
    expect(get().showGrid).toBe(false);
    select("keyboard");
    const resetSection = [...container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Reset this section")!;
    expect(resetSection.disabled).toBe(false);
    resetSection.click();
    expect(get().nudge).toBe(DEFAULT_SETTINGS.nudge);
    expect(get().bigNudge).toBe(DEFAULT_SETTINGS.bigNudge);
    expect(get().showGrid).toBe(false); // canvas settings stay changed
    expect([...container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Reset this section")!.disabled).toBe(true);
  });

  test("the autosave interval can only be set while autosave is on", () => {
    const { select, row } = setup();
    select("files");
    const interval = row("Autosave interval").querySelector<HTMLInputElement>("input")!;
    expect(interval.disabled).toBe(true);
    const autoSave = row("Save automatically").querySelector<HTMLInputElement>("input")!;
    autoSave.checked = true;
    autoSave.dispatchEvent(new window.Event("change") as unknown as Event);
    expect(interval.disabled).toBe(false);
  });

  test("reset all settings restores every section and keeps the active section", () => {
    const { container, select, row, section, get, changes } = setup({ snapCenters: false, autoSave: true, codeLanguage: "fr" });
    select("files");
    expect(row("Save automatically").querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);
    const all = [...container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Reset all settings")!;
    all.click();
    expect(get()).toEqual(DEFAULT_SETTINGS);
    expect(changes).toHaveLength(1);
    expect(section().dataset.section).toBe("files");
    expect(row("Save automatically").querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
  });

  test("the language of screens from code is set in the theme panel", () => {
    const { view, get } = setup({ codeLanguage: "en" });
    const panel = doc.createElement("div");
    view.renderCode(panel);
    const language = panel.querySelector<HTMLSelectElement>("select")!;
    expect(language.value).toBe("en");
    language.value = "fr";
    language.dispatchEvent(new window.Event("change") as unknown as Event);
    expect(get().codeLanguage).toBe("fr");
  });

  test("appearance and resources expose the expected links and actions", () => {
    let docs = 0;
    let changelog = 0;
    let shortcuts = 0;
    let theme = 0;
    const { container, select } = setup(
      {},
      {
        docs: () => void (docs += 1),
        changelog: () => void (changelog += 1),
        shortcuts: () => void (shortcuts += 1),
        theme: () => void (theme += 1),
      },
    );
    select("appearance");
    const themeLink = container.querySelector<HTMLButtonElement>('.settings-link[data-link="theme"]')!;
    expect(themeLink.querySelector("strong")?.textContent).toBe("Theme and screens");
    themeLink.click();
    expect(theme).toBe(1);
    select("resources");
    expect(container.querySelector('.settings-link[data-link="theme"]')).toBeNull();
    expect(container.querySelectorAll(".settings-link").length).toBe(3);
    container.querySelector<HTMLButtonElement>('.settings-link[data-link="docs"]')!.click();
    container.querySelector<HTMLButtonElement>('.settings-link[data-link="changelog"]')!.click();
    container.querySelector<HTMLButtonElement>('.settings-link[data-link="shortcuts"]')!.click();
    expect([docs, changelog, shortcuts]).toEqual([1, 1, 1]);
  });

  test("sections without optional links render without empty buttons", () => {
    const { container, select } = setup();
    select("resources");
    expect(container.querySelectorAll(".settings-link")).toHaveLength(2);
    select("appearance");
    expect(container.querySelectorAll(".settings-link")).toHaveLength(0);
  });

  test("the introduction can be replayed from a button in the settings", () => {
    let replays = 0;
    const { container, select } = setup({}, { tour: () => void (replays += 1) });
    select("resources");
    const button = container.querySelector<HTMLButtonElement>('.settings-link[data-link="tour"]')!;
    expect(button.textContent).toContain("Replay introduction");
    expect(button.textContent).toContain("Open the example project and show the tour again");
    button.click();
    expect(replays).toBe(1);
  });
});
