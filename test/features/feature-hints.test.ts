import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createFeatureHints } from "../../src/app/greetings/feature-hints.ts";
import { HINTS_STORAGE_KEY, loadHintState, markHintSeen, resetHints, skipAllHints } from "../../src/app/greetings/hint-state.ts";
import { FEATURE_HINTS } from "../../src/app/greetings/hint-texts.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document;
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { document: Document }).document = doc;
(globalThis as unknown as { Event: unknown }).Event = window.Event;
(globalThis as unknown as { KeyboardEvent: unknown }).KeyboardEvent = window.KeyboardEvent;

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

function target(html: string): HTMLElement {
  doc.body.replaceChildren();
  const host = doc.createElement("div");
  host.innerHTML = html;
  doc.body.appendChild(host);
  return host;
}

describe("feature hint state", () => {
  test("tracks seen hints, skipping all and resetting", () => {
    const storage = memory();
    expect(loadHintState(storage)).toEqual({ skipped: false, seen: [] });
    markHintSeen("screens", storage);
    expect(loadHintState(storage)).toEqual({ skipped: false, seen: ["screens"] });
    skipAllHints(storage);
    expect(loadHintState(storage).skipped).toBe(true);
    resetHints(storage);
    expect(loadHintState(storage)).toEqual({ skipped: false, seen: [] });
    const broken = { getItem: () => "{nope", setItem: () => {}, removeItem: () => {} };
    expect(loadHintState(broken)).toEqual({ skipped: false, seen: [] });
  });
});

describe("interactive feature hints", () => {
  test("points at a feature once, can be dismissed, skipped or reset", () => {
    const storage = memory();
    target(
      '<section id="screens-panel"><div class="screens-actions"></div></section><section id="checks-panel"><div id="checks-body"><section class="checks-overview"></section></div></section>',
    );
    expect(Object.keys(FEATURE_HINTS)).toEqual(["screens", "icons", "live", "checks", "preview"]);
    const hints = createFeatureHints({ storage });
    hints.visit("checks");
    const layer = doc.querySelector<HTMLElement>(".feature-hint-layer")!;
    expect(layer.dataset.hint).toBe("checks");
    expect(layer.querySelector(".feature-hint-title")?.textContent).toBe("Fix common issues in one click");
    expect(layer.querySelector(".feature-hint-spotlight")).toBeTruthy();
    expect(loadHintState(storage).seen).toEqual(["checks"]);
    layer.querySelector<HTMLButtonElement>(".feature-hint-got")!.click();
    expect(doc.querySelector(".feature-hint-layer")).toBeNull();
    hints.visit("checks");
    expect(doc.querySelector(".feature-hint-layer")).toBeNull();

    hints.visit("screens");
    expect(doc.querySelector(".feature-hint-layer")?.getAttribute("data-hint")).toBe("screens");
    doc.querySelector<HTMLButtonElement>(".feature-hint-skip")!.click();
    expect(doc.querySelector(".feature-hint-layer")).toBeNull();
    expect(loadHintState(storage).skipped).toBe(true);
    hints.visit("checks");
    expect(doc.querySelector(".feature-hint-layer")).toBeNull();

    hints.reset();
    expect(storage.getItem(HINTS_STORAGE_KEY)).not.toBeNull();
    hints.visit("screens");
    expect(doc.querySelector(".feature-hint-layer")?.getAttribute("data-hint")).toBe("screens");
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(doc.querySelector(".feature-hint-layer")).toBeNull();
  });

  test("does not mark a hint seen when its target is not on screen yet", () => {
    const storage = memory();
    target("");
    const hints = createFeatureHints({ storage });
    hints.visit("live");
    expect(loadHintState(storage).seen).toEqual([]);
    const form = doc.createElement("form");
    form.id = "live-form";
    doc.body.appendChild(form);
    hints.visit("live");
    expect(doc.querySelector(".feature-hint-layer")?.getAttribute("data-hint")).toBe("live");
    hints.close();
    expect(doc.querySelector(".feature-hint-layer")).toBeNull();
  });
});
