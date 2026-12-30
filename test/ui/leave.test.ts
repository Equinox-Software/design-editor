import { beforeAll, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { removeAfterExit } from "../../src/ui/leave.ts";

beforeAll(() => {
  const window = new Window();
  Object.assign(globalThis, { window, document: window.document });
});

function shown(animations?: Array<Promise<unknown>>): HTMLElement {
  const element = document.createElement("div");
  if (animations) element.getAnimations = () => animations.map((finished) => ({ finished }) as Animation);
  document.body.append(element);
  return element;
}

describe("removing what was closed", () => {
  test("happens at once when nothing is animated", () => {
    for (const element of [shown(), shown([])]) {
      removeAfterExit(element);
      expect(element.isConnected).toBe(false);
    }
  });

  test("waits for the animations, also when one is cancelled", async () => {
    let finish = (): void => {};
    let cancel = (): void => {};
    const element = shown([new Promise<void>((resolve) => (finish = resolve)), new Promise<void>((_, reject) => (cancel = reject))]);
    removeAfterExit(element);
    finish();
    await Bun.sleep(0);
    expect(element.isConnected).toBe(true);
    cancel();
    await Bun.sleep(0);
    expect(element.isConnected).toBe(false);
  });

  test("does not wait forever", async () => {
    const element = shown([new Promise(() => {})]);
    removeAfterExit(element);
    await Bun.sleep(1100);
    expect(element.isConnected).toBe(false);
  });
});
