import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";
import type { CompareRequest } from "../../src/features/versions/compare-view.ts";
import { applyLayerChange } from "../../src/core/editing/take-changes.ts";

const window = new Window();
Object.assign(globalThis, { window, document: window.document, ResizeObserver: window.ResizeObserver });
const { createCompareView } = await import("../../src/features/versions/compare-view.ts");

function shop(change: (doc: DesignDoc) => void = () => {}): DesignDoc {
  const doc = createDoc("Shop");
  doc.tokens = { ink: "#111111" };
  doc.root.push(
    createNode("frame", { name: "Home", w: 300, h: 500, children: [createNode("text", { name: "Title", text: "Shop", w: 100, h: 20 })] }),
    createNode("frame", { name: "Cart", x: 400, w: 300, h: 500 }),
  );
  change(doc);
  return parseDesign(serializeDesign(doc));
}
const renamed = (doc: DesignDoc): void => void (doc.root[0].children[0].text = "Store");

const all = <T extends HTMLElement = HTMLElement>(selector: string): T[] => [...document.querySelectorAll<T>(`dialog.compare ${selector}`)];
const texts = (selector: string): Array<string | null> => all(selector).map((element) => element.textContent);
const modeButton = (label: string): HTMLElement => all(".seg button").find((button) => button.textContent === label)!;
const visibleButton = (label: string): HTMLElement | undefined => all("button:not(.hidden)").find((button) => button.textContent === label);

beforeEach(() => document.body.replaceChildren());

function open(after: DesignDoc, extra: Partial<CompareRequest> = {}): void {
  createCompareView().open({ title: "Shop", before: { label: "Yesterday", doc: shop() }, after: { label: "Now", doc: after }, ...extra });
}

describe("comparing two versions", () => {
  test("starts at a changed screen and lists the others behind it", () => {
    open(shop((doc) => (renamed(doc), doc.root.push(createNode("frame", { name: "Checkout", x: 800, w: 300, h: 500 })))));
    expect(texts(".overview-summary")).toEqual(["1 changed, 1 new"]);
    expect(texts(".compare-list > .compare-screen > span")).toEqual(["Home", "Checkout"]);
    expect(all("[aria-current=true] > span")[0].textContent).toBe("Home");
    expect(texts(".compare-list summary")).toEqual(["1 unchanged"]);
    expect(texts("figcaption")).toEqual(["Yesterday", "Now"]);
  });

  test("shows a new screen alone", () => {
    open(shop((doc) => doc.root.push(createNode("frame", { name: "Checkout", x: 800, w: 300, h: 500 }))));
    expect(texts("figcaption")).toEqual(["Now"]);
    expect(texts(".compare-changes h3")).toEqual(["New"]);
  });

  test("says when nothing differs", () => {
    open(shop());
    expect(texts(".overview-summary")).toEqual(["No differences"]);
    expect(texts(".compare-stage")).toEqual(["Nothing differs between the two versions."]);
  });

  test("the slider uncovers the newer version only in its own mode", () => {
    open(shop(renamed));
    const slider = all<HTMLInputElement>(".compare-slider")[0];
    const newer = (): string => all(".compare-after .compare-page")[0].style.clipPath;
    expect([slider.classList.contains("hidden"), newer()]).toEqual([true, ""]);
    modeButton("Slider").click();
    slider.value = "30";
    slider.dispatchEvent(new window.Event("input"));
    expect(slider.classList.contains("hidden")).toBe(false);
    expect(newer()).toContain("30%");
    modeButton("Difference").click();
    expect([slider.classList.contains("hidden"), newer()]).toEqual([true, ""]);
    expect(texts(".seg [aria-pressed=true]")).toEqual(["Difference"]);
  });

  test("changed color tokens stand with both values", () => {
    open(shop((doc) => void (doc.tokens = { ink: "#222222", paper: "#ffffff" })));
    expect(texts(".compare-token span")).toEqual(["ink: #111111 → #222222", "paper: none → #ffffff"]);
  });
});

describe("taking changes over", () => {
  test("a layer is offered once it is picked, and is gone from the list when taken", () => {
    const now = shop(renamed);
    const before = shop();
    open(now, {
      before: { label: "Yesterday", doc: before },
      takeLayer: { label: "Restore layer", run: (screen, change) => void applyLayerChange(now, screen.after ?? null, change, before, "before") },
    });
    expect(visibleButton("Restore layer")).toBeUndefined();
    all(".compare-change")[0].click();
    expect(all(".compare-change")[0].getAttribute("aria-pressed")).toBe("true");
    visibleButton("Restore layer")!.click();
    expect(now.root[0].children[0].text).toBe("Shop");
    expect(texts(".overview-summary")).toEqual(["No differences"]);
  });

  test("a picked layer is let go by a second click", () => {
    open(shop(renamed), { takeLayer: { label: "Restore layer", run: () => {} } });
    all(".compare-change")[0].click();
    all(".compare-change")[0].click();
    expect(all(".compare-change[aria-pressed=true]")).toEqual([]);
    expect(visibleButton("Restore layer")).toBeUndefined();
  });

  test("a whole screen is handed over, an unchanged one is not offered", () => {
    const taken: string[] = [];
    open(shop(renamed), { take: { label: "Restore screen", run: (screen) => void taken.push(screen.name) } });
    visibleButton("Restore screen")!.click();
    expect(taken).toEqual(["Home"]);
    all("details .compare-screen")[0].click();
    expect(all("[aria-current=true] > span")[0].textContent).toBe("Cart");
    expect(visibleButton("Restore screen")).toBeUndefined();
  });
});
