import { afterEach, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Window } from "happy-dom";
import { showTour } from "../../src/features/tour/tour.ts";
import { createMenu } from "../../src/ui/menu.ts";
import { createPalette } from "../../src/ui/palette.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document as unknown as Document;
Object.assign(globalThis, {
  window,
  document: doc,
  Event: window.Event,
  CustomEvent: window.CustomEvent,
  KeyboardEvent: window.KeyboardEvent,
  MouseEvent: window.MouseEvent,
  HTMLElement: window.HTMLElement,
});

// happy-dom has no native modal dialog methods.
const Dialog = (window as unknown as { HTMLDialogElement?: { prototype: Record<string, unknown> } }).HTMLDialogElement;
if (Dialog) {
  Dialog.prototype.showModal = function (this: HTMLElement) {
    this.setAttribute("open", "");
  };
  Dialog.prototype.close = function (this: HTMLElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new window.Event("close"));
  };
}

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

afterEach(() => {
  doc.body.replaceChildren();
  for (const dialog of [...doc.querySelectorAll("dialog")]) dialog.remove();
});

describe("keyboard-only audit", () => {
  test("context menus open with focus, cycle with arrows, and close with Escape or Tab", () => {
    const returnFocus = doc.createElement("button");
    returnFocus.textContent = "Open menu";
    const root = doc.createElement("div");
    root.className = "menu hidden";
    doc.body.append(returnFocus, root);
    returnFocus.focus();
    const ran: string[] = [];
    const menu = createMenu(root);
    menu.open(
      [
        { label: "One", run: () => ran.push("one") },
        { label: "Disabled", disabled: true, run: () => ran.push("disabled") },
        { label: "Two", run: () => ran.push("two") },
      ],
      0,
      0,
    );
    const enabled = [...root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    expect(doc.activeElement).toBe(enabled[0]);
    const key = (target: EventTarget, name: string): void => {
      target.dispatchEvent(new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    };
    key(enabled[0], "ArrowDown");
    expect(doc.activeElement).toBe(enabled[1]);
    key(enabled[1], "ArrowDown");
    expect(doc.activeElement).toBe(enabled[0]);
    key(enabled[0], "End");
    expect(doc.activeElement).toBe(enabled[1]);
    key(enabled[1], "Home");
    expect(doc.activeElement).toBe(enabled[0]);
    key(enabled[0], "Enter");
    enabled[0].click();
    expect(ran).toEqual(["one"]);
    expect(menu.isOpen()).toBe(false);
    expect(doc.activeElement).toBe(returnFocus);

    menu.open(
      [
        { label: "One", run: () => {} },
        { label: "Two", run: () => {} },
      ],
      0,
      0,
    );
    key(doc.activeElement!, "Escape");
    expect(menu.isOpen()).toBe(false);
    expect(doc.activeElement).toBe(returnFocus);
    menu.open([{ label: "One", run: () => {} }], 0, 0);
    key(doc.activeElement!, "Tab");
    expect(menu.isOpen()).toBe(false);
  });

  test("the command palette closes with Escape and returns focus", () => {
    const opener = doc.createElement("button");
    opener.textContent = "Commands";
    const dialog = doc.createElement("dialog") as HTMLDialogElement;
    const input = doc.createElement("input");
    const list = doc.createElement("div");
    list.setAttribute("role", "listbox");
    dialog.append(input, list);
    doc.body.append(opener, dialog);
    opener.focus();
    const ran: string[] = [];
    const openPalette = createPalette(dialog, () => [
      { title: "Alpha action", detail: "Action", run: () => ran.push("alpha") },
      { title: "Beta action", detail: "Action", run: () => ran.push("beta") },
    ]);
    openPalette();
    expect(dialog.hasAttribute("open")).toBe(true);
    dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(doc.activeElement).toBe(opener);

    openPalette();
    input.value = "beta";
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(ran).toEqual(["beta"]);
  });

  test("the welcome tour closes from the keyboard with Escape", () => {
    const storage = memory();
    const done: string[] = [];
    const handle = showTour({ storage, onDone: (reason) => done.push(reason) });
    handle.dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(handle.dialog.isConnected).toBe(false);
    expect(done).toEqual(["skipped"]);
    expect(storage.getItem("slate.tour.v1")).toBe("1");
  });

  test("every button in the static page shell has an accessible name", async () => {
    const html = await readFile(join(import.meta.dir, "../..", "index.html"), "utf8");
    const parsed = new window.DOMParser().parseFromString(html, "text/html");
    const missing = [...parsed.querySelectorAll("button")].filter((button) => {
      const label = (button.getAttribute("aria-label") ?? "").trim();
      const title = (button.getAttribute("title") ?? "").trim();
      const text = (button.textContent ?? "").trim();
      return !label && !title && !text;
    });
    expect(missing.map((button) => button.id || button.outerHTML.slice(0, 80))).toEqual([]);
  });
});
