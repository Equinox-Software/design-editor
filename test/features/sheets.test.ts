import { beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";

const page = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: page, document: page.document, location: page.location });
const { createSheets } = await import("../../src/app/sheets.ts");

const PANELS = {
  "left-panel": "layers-toggle",
  inspector: "inspector-toggle",
  "agent-panel": "agent-toggle",
  "comments-panel": "comments-toggle",
  "history-panel": "history-open",
  "projects-panel": "projects-toggle",
  "theme-panel": "theme-toggle",
  "find-panel": "find-close",
};
const byId = (id: string): HTMLElement => document.getElementById(id)!;
const settled = (): Promise<void> => Bun.sleep(5);

let window: Window;

function setup(width: number): void {
  window = new Window({ width, height: 800 });
  Object.assign(globalThis, { window, document: window.document, MutationObserver: window.MutationObserver });
  document.body.innerHTML = '<div id="sheet-bar" class="hidden"><button id="sheet-close"></button></div><div id="stage" data-view="canvas"></div>';
  for (const [panel, toggle] of Object.entries(PANELS)) {
    const isDrawer = panel === "left-panel" || panel === "inspector";
    document.body.insertAdjacentHTML("beforeend", `<button id="${toggle}"></button><div id="${panel}" class="${isDrawer ? "" : "hidden"}"></div>`);
    byId(toggle).addEventListener("click", () => byId(panel).classList.toggle(isDrawer ? "drawer-open" : "hidden"));
  }
  byId("sheet-bar").setPointerCapture = () => {};
  createSheets();
}
beforeEach(() => setup(390));

const isBarShown = (): boolean => !byId("sheet-bar").classList.contains("hidden");
const pointer = (type: string, clientY: number, timeStamp: number): void => {
  const event = new window.PointerEvent(type, { bubbles: true, clientY, pointerId: 1 });
  Object.defineProperty(event, "timeStamp", { value: timeStamp });
  byId("sheet-bar").dispatchEvent(event as unknown as Event);
};

test("the bar closes the open sheet, and a second sheet takes the place of the first", async () => {
  byId("layers-toggle").click();
  await settled();
  expect(isBarShown()).toBe(true);
  byId("agent-toggle").click();
  await settled();
  expect(byId("left-panel").classList.contains("drawer-open")).toBe(false);
  expect(byId("agent-panel").classList.contains("hidden")).toBe(false);
  byId("sheet-close").click();
  await settled();
  expect(byId("agent-panel").classList.contains("hidden")).toBe(true);
  expect(isBarShown()).toBe(false);
});

test("a swipe down closes the sheet, a small slow move does not", async () => {
  byId("history-open").click();
  await settled();
  pointer("pointerdown", 300, 0);
  pointer("pointermove", 320, 400);
  expect(byId("history-panel").style.getPropertyValue("translate")).toBe("0 20px");
  pointer("pointerup", 320, 500);
  expect(byId("history-panel").classList.contains("hidden")).toBe(false);
  expect(byId("history-panel").style.getPropertyValue("translate")).toBe("");
  pointer("pointerdown", 300, 1000);
  pointer("pointerup", 380, 1400);
  expect(byId("history-panel").classList.contains("hidden")).toBe(true);
});

test("another view closes the sheet, the same one does not", async () => {
  byId("projects-toggle").click();
  await settled();
  byId("stage").dataset.view = "canvas";
  await settled();
  expect(isBarShown()).toBe(true);
  byId("stage").dataset.view = "settings";
  await settled();
  expect(byId("projects-panel").classList.contains("hidden")).toBe(true);
  expect(isBarShown()).toBe(false);
});

test("a wide window has no sheets", async () => {
  setup(1280);
  byId("agent-toggle").click();
  byId("history-open").click();
  await settled();
  expect(isBarShown()).toBe(false);
  expect(byId("agent-panel").classList.contains("hidden")).toBe(false);
});
