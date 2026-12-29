import { beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { attachContextMenu, type MenuPlace } from "../../src/ui/context-menu.ts";

let window: Window;
let element: HTMLElement;
let places: MenuPlace[];

beforeEach(() => {
  window = new Window();
  Object.assign(globalThis, { window, document: window.document });
  element = document.createElement("div");
  document.body.append(element);
  places = [];
  attachContextMenu(element, (place) => places.push(place));
});

const send = (type: string, init: Record<string, unknown> = {}): void =>
  void element.dispatchEvent(new window.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, ...init }) as unknown as Event);

test("a held finger opens the menu once, also where the browser asks too", async () => {
  send("pointerdown", { pointerType: "touch", clientX: 5, clientY: 7 });
  await Bun.sleep(520);
  send("contextmenu", { pointerType: "touch" });
  expect(places.map((place) => [place?.clientX, place?.clientY])).toEqual([[5, 7]]);
});

test("a moving finger, a second finger and a short tap do not", async () => {
  send("pointerdown", { pointerType: "touch" });
  send("pointermove", { pointerType: "touch", clientX: 30 });
  await Bun.sleep(520);
  send("pointerdown", { pointerType: "touch" });
  send("pointerdown", { pointerType: "touch", pointerId: 2 });
  await Bun.sleep(520);
  send("pointerdown", { pointerType: "touch" });
  send("pointerup", { pointerType: "touch" });
  await Bun.sleep(520);
  expect(places).toEqual([]);
});

test("the mouse has a place, the menu key has none", () => {
  send("pointerdown", { pointerType: "mouse", button: 2 });
  send("contextmenu", { clientX: 9, clientY: 9 });
  element.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ContextMenu", bubbles: true }) as unknown as Event);
  send("contextmenu");
  expect(places.map((place) => place?.clientX ?? null)).toEqual([9, null]);
});
