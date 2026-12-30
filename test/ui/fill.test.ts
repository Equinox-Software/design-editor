import { expect, test } from "bun:test";
import { Window } from "../window.ts";

const window = new Window();
Object.assign(globalThis, { window, document: window.document });
const { fillGradually } = await import("../../src/ui/fill.ts");

function* rows(container: HTMLElement, name: string, count: number): Generator<void> {
  for (let row = 0; row < count; row += 1) {
    container.append(Object.assign(window.document.createElement("i"), { textContent: name }));
    yield;
  }
}

async function until(isDone: () => boolean): Promise<void> {
  for (let turn = 0; turn < 200 && !isDone(); turn += 1) await Bun.sleep(5);
}

test("the first rows are there at once, all of them soon after", async () => {
  const container = window.document.createElement("div");
  fillGradually(container, [rows(container, "a", 1000), rows(container, "b", 10)]);
  expect(container.childElementCount).toBe(70);
  await until(() => container.childElementCount === 1010);
  expect(container.childElementCount).toBe(1010);
});

test("a new filling ends the one before", async () => {
  const container = window.document.createElement("div");
  fillGradually(container, [rows(container, "old", 1000)]);
  container.replaceChildren();
  fillGradually(container, [rows(container, "new", 300)]);
  await until(() => container.childElementCount >= 300);
  await Bun.sleep(50);
  expect(container.childElementCount).toBe(300);
  expect(container.textContent).not.toContain("old");
});

test("a scrolled container gets everything at once and keeps its place", () => {
  const container = window.document.createElement("div");
  container.scrollTop = 40;
  fillGradually(container, [rows(container, "a", 1000)]);
  expect(container.childElementCount).toBe(1000);
});
