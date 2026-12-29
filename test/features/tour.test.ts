import { afterEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import {
  TOUR_STEPS,
  TOUR_STORAGE_KEY,
  markTourSeen,
  maybeShowTour,
  shouldShowTour,
  showTour,
  tourSeen,
  type TourHandle,
} from "../../src/features/tour/tour.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document as unknown as Document;
(globalThis as unknown as { document: Document }).document = doc;
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { Event: unknown }).Event = window.Event;

// happy-dom has no native modal dialog methods; mirror the browser contract the tour relies on.
const Dialog = (window as unknown as { HTMLDialogElement?: { prototype: Record<string, unknown> } }).HTMLDialogElement;
if (Dialog) {
  Dialog.prototype.showModal = function (this: HTMLElement) {
    this.setAttribute("open", "");
  };
  Dialog.prototype.close = function (this: HTMLElement & { returnValue: string }, value?: string) {
    this.returnValue = value ?? "";
    this.removeAttribute("open");
    this.dispatchEvent(new window.Event("close"));
  };
}

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

let open: TourHandle | null = null;

afterEach(() => {
  if (open?.dialog.isConnected) open.dialog.remove();
  open = null;
  for (const leftover of [...doc.querySelectorAll("dialog.tour")]) leftover.remove();
});

describe("welcome tour", () => {
  test("shows only on a fresh browser and remembers being seen", () => {
    const storage = memoryStorage();
    expect(shouldShowTour(storage)).toBe(true);
    expect(tourSeen(storage)).toBe(false);
    markTourSeen(storage);
    expect(storage.getItem(TOUR_STORAGE_KEY)).toBe("1");
    expect(shouldShowTour(storage)).toBe(false);

    const broken = {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {
        throw new Error("storage blocked");
      },
    };
    expect(shouldShowTour(broken)).toBe(true);
    expect(() => markTourSeen(broken)).not.toThrow();
    expect(maybeShowTour({ storage })).toBeNull();
  });

  test("walks through the steps, finishes and remembers the tour", () => {
    const storage = memoryStorage();
    const done: string[] = [];
    open = showTour({ storage, onDone: (reason) => done.push(reason) });
    const dialog = open.dialog;
    expect(dialog.classList.contains("tour")).toBe(true);
    expect(dialog.getAttribute("aria-labelledby")).toBe("tour-title");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.hasAttribute("role")).toBe(false);
    expect(dialog.hasAttribute("aria-modal")).toBe(false);
    expect(dialog.querySelector("h1#tour-title")?.textContent).toBe(TOUR_STEPS[0].title);
    expect(dialog.querySelector(".tour-progress")?.textContent).toBe(`1 of ${TOUR_STEPS.length}`);
    expect(dialog.querySelector<HTMLButtonElement>(".tour-back")?.disabled).toBe(true);
    expect(dialog.querySelector(".tour-example-note")?.textContent).toContain("Example project");
    expect(dialog.querySelector(".tour-example-note")?.textContent).toContain("example project");
    expect(doc.activeElement).toBe(dialog.querySelector(".tour-next"));

    const next = dialog.querySelector<HTMLButtonElement>(".tour-next")!;
    const back = dialog.querySelector<HTMLButtonElement>(".tour-back")!;
    const skip = dialog.querySelector<HTMLButtonElement>(".tour-skip")!;
    next.click();
    expect(dialog.querySelector("h1#tour-title")?.textContent).toBe(TOUR_STEPS[1].title);
    expect(dialog.querySelector(".tour-progress")?.textContent).toBe(`2 of ${TOUR_STEPS.length}`);
    expect(back.disabled).toBe(false);
    expect(dialog.querySelectorAll(".tour-tips li").length).toBe(TOUR_STEPS[1].tips.length);
    expect(dialog.querySelectorAll(".tour-dots .tour-dot").length).toBe(TOUR_STEPS.length);

    back.click();
    expect(dialog.querySelector(".tour-progress")?.textContent).toBe(`1 of ${TOUR_STEPS.length}`);
    for (let step = 1; step < TOUR_STEPS.length; step += 1) next.click();
    expect(next.textContent).toBe("Start designing");
    next.click();
    expect(done).toEqual(["done"]);
    expect(storage.getItem(TOUR_STORAGE_KEY)).toBe("1");
    expect(dialog.isConnected).toBe(false);
    expect(skip.hasAttribute("open")).toBe(false);
  });

  test("skipping closes the tour and marks it seen", () => {
    const storage = memoryStorage();
    const done: string[] = [];
    open = showTour({ storage, onDone: (reason) => done.push(reason) });
    open.dialog.querySelector<HTMLButtonElement>(".tour-skip")!.click();
    expect(done).toEqual(["skipped"]);
    expect(storage.getItem(TOUR_STORAGE_KEY)).toBe("1");
    expect(doc.querySelector("dialog.tour")).toBeNull();
  });

  test("clicking the backdrop closes and skips the tour", () => {
    const storage = memoryStorage();
    const done: string[] = [];
    open = showTour({ storage, onDone: (reason) => done.push(reason) });
    open.dialog.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    expect(done).toEqual(["skipped"]);
    expect(tourSeen(storage)).toBe(true);
  });

  test("can be reopened explicitly and reopens the active tour instead of stacking dialogs", () => {
    const storage = memoryStorage();
    markTourSeen(storage);
    open = showTour({ storage });
    expect(doc.querySelectorAll("dialog.tour")).toHaveLength(1);
    const second = showTour({ storage });
    expect(second).toBe(open);
    expect(doc.querySelectorAll("dialog.tour")).toHaveLength(1);
    open.dialog.close();
  });

  test("omits the example project note only when asked", () => {
    const storage = memoryStorage();
    open = showTour({ storage, example: false });
    expect(open.dialog.querySelector(".tour-example-note")).toBeNull();
  });
});
