import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { doesWork, REBUILT } from "../../bench/work.ts";

const window = new Window();
const make = (): HTMLElement => window.document.createElement("div") as unknown as HTMLElement;

test("a scenario works when each run changes the page or has another result", () => {
  const target = make();
  let runs = 0;
  const filled = (): HTMLElement => {
    const element = make();
    element.append("x");
    return element;
  };
  expect(doesWork({ shown: [target], run: () => target.replaceChildren(make()) }, window)).toBe(true);
  expect(doesWork({ shown: [target], run: () => void (target.style.left = `${++runs}px`) }, window)).toBe(true);
  expect(doesWork({ run: () => ({ width: ++runs }) }, window)).toBe(true);
  expect(doesWork({ run: filled }, window)).toBe(true);
});

test("a scenario does nothing when a cache answers, however long it takes", () => {
  const target = make();
  let runs = 0;
  expect(doesWork({ shown: [target], run: () => {} }, window)).toBe(false);
  expect(doesWork({ run: () => ({ width: 1 }) }, window)).toBe(false);
  expect(doesWork({ run: make }, window)).toBe(false);
  expect(doesWork({ run: () => Math.min(++runs, 2) }, window)).toBe(false);
});

test("a cached scenario may mark something, but not build elements again", () => {
  const target = make();
  let runs = 0;
  expect(doesWork({ shown: [target], run: () => target.setAttribute("data-run", String(++runs)) }, window, REBUILT)).toBe(false);
  expect(doesWork({ shown: [target], run: () => target.replaceChildren(make()) }, window, REBUILT)).toBe(true);
});
