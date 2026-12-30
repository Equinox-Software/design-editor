import { afterEach, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createMenu } from "../../src/ui/menu.ts";

const window = new Window();
for (const name of ["document", "window"] as const) (globalThis as Record<string, unknown>)[name] = name === "window" ? window : window.document;

const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
  document.body.replaceChildren();
});

function keysInMenu(isTouch: boolean): string[] {
  window.matchMedia = ((query: string) => ({ matches: isTouch && query === "(pointer: coarse)" })) as unknown as typeof window.matchMedia;
  const root = document.createElement("div");
  root.className = "hidden";
  document.body.append(root);
  createMenu(root).open(
    [
      { label: "Copy", shortcut: "Ctrl+C", run() {} },
      { label: "Otherwise", hint: "Home", run() {} },
    ],
    0,
    0,
  );
  return [...root.querySelectorAll("kbd")].map((key) => key.textContent);
}

test("menus show shortcuts only where there is a keyboard, and other hints everywhere", () => {
  expect(keysInMenu(false)).toEqual(["Ctrl+C", "Home"]);
  expect(keysInMenu(true)).toEqual(["", "Home"]);
});
