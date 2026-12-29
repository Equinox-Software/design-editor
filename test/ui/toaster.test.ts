import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createToaster, type Toaster } from "../../src/ui/toaster.ts";

let window: Window;
let host: HTMLElement;
let toaster: Toaster;

beforeEach(() => {
  window = new Window();
  Object.assign(globalThis, { window, document: window.document });
  host = document.createElement("div");
  document.body.append(host);
  toaster = createToaster(host);
});
afterEach(() => host.replaceChildren());

const shown = (): Array<string | null> => [...host.querySelectorAll(".alert-text")].map((text) => text.textContent);
const pointer = (type: string, clientX: number, timeStamp: number): Event =>
  Object.defineProperty(new window.PointerEvent(type, { bubbles: true, button: 0, clientX, pointerId: 1 }), "timeStamp", {
    value: timeStamp,
  }) as unknown as Event;

describe("toasts", () => {
  test("pile up to three, the newest in front, each once", () => {
    toaster.show("one");
    toaster.show("two", "success");
    toaster.show("one", "warning");
    expect(shown()).toEqual(["one", "two"]);
    toaster.show("three", "error");
    toaster.show("four");
    expect(shown()).toEqual(["four", "three", "one"]);
    const cards = [...host.querySelectorAll<HTMLElement>(".toast-card")];
    expect(cards.map((card) => card.style.getPropertyValue("--index"))).toEqual(["0", "1", "2"]);
    expect(cards.map((card) => card.hasAttribute("data-behind"))).toEqual([false, true, true]);
    host.querySelector<HTMLButtonElement>(".alert-close")!.click();
    expect(shown()).toEqual(["three", "one"]);
  });

  test("spread out while the keyboard is on them, and give the focus back", () => {
    const button = document.createElement("button");
    document.body.append(button);
    expect(toaster.focus()).toBe(false);
    toaster.show("one");
    toaster.show("two");
    button.focus();
    expect(toaster.focus()).toBe(true);
    expect(host.hasAttribute("data-open")).toBe(true);
    const escape = (): void =>
      void document.activeElement!.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event);
    escape();
    expect(shown()).toEqual(["one"]);
    expect(host.contains(document.activeElement)).toBe(true);
    escape();
    expect(shown()).toEqual([]);
    expect(document.activeElement).toBe(button);
    expect(host.hasAttribute("data-open")).toBe(false);
  });

  test("are thrown away with a swipe, not with a twitch", () => {
    toaster.show("one");
    const card = host.querySelector<HTMLElement>(".toast-card")!;
    card.setPointerCapture = () => {};
    const swipe = (distance: number): void => {
      card.dispatchEvent(pointer("pointerdown", 100, 0));
      card.dispatchEvent(pointer("pointermove", 100 + distance, 100));
      card.dispatchEvent(pointer("pointerup", 100 + distance, 100));
    };
    swipe(6);
    expect(shown()).toEqual(["one"]);
    expect(card.style.getPropertyValue("--swipe")).toBe("");
    swipe(80);
    expect(shown()).toEqual([]);
  });
});
