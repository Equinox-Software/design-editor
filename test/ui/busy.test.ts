import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { say } from "../../src/ui/alert.ts";
import { whileBusy } from "../../src/ui/busy.ts";

const before = globalThis.document;
beforeEach(() => {
  globalThis.document = new Window().document as unknown as Document;
});
afterEach(() => {
  globalThis.document = before;
});

const bars = (): number => document.querySelectorAll(".busy-bar").length;

describe("loading", () => {
  test("one bar shows until all slow work is done", async () => {
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    const all = [whileBusy(first.promise), whileBusy(second.promise)];
    expect(bars()).toBe(0);
    await Bun.sleep(200);
    expect(bars()).toBe(1);
    first.resolve();
    await all[0];
    expect(bars()).toBe(1);
    second.resolve();
    await all[1];
    expect(bars()).toBe(0);
  });

  test("quick work shows no bar, and a failure is passed on", async () => {
    expect(await whileBusy(Promise.resolve(7))).toBe(7);
    await expect(whileBusy(Promise.reject(new Error("offline")))).rejects.toThrow("offline");
    await Bun.sleep(200);
    expect(bars()).toBe(0);
  });

  test("a message pulses only while it says that something is busy", () => {
    const status = document.createElement("p");
    say(status, "Cloning…", "busy");
    expect(status.className).toBe("loading");
    say(status, "No such repository", "error");
    expect(status.classList.contains("loading")).toBe(false);
  });

  test("the pulse also runs with reduced motion", async () => {
    const css = await Bun.file(new URL("../../styles/skeletons.css", import.meta.url)).text();
    const reduced = /@media \(prefers-reduced-motion[^]*?\n}\n/.exec(css)![0];
    expect(css).toContain("@keyframes loading-pulse");
    expect(reduced).not.toMatch(/\.skeleton|\.loading|\.busy-bar/);
  });
});
