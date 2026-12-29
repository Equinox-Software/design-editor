import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createDoc, createNode } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document as unknown as Document;
Object.assign(globalThis, { window, document: doc, Event: window.Event, KeyboardEvent: window.KeyboardEvent });
const { createAccessibilityPreview } = await import("../../src/app/accessibility-preview.ts");

describe("accessibility preview panel", () => {
  test("shows focus stops, jumps to layers, steps through stops and closes with Escape", () => {
    const design = createDoc("Access");
    const screen = createNode("frame", { name: "Home", w: 320, h: 480 });
    screen.children.push(
      createNode("text", { id: "buy", name: "Buy", w: 100, h: 24, text: "Buy", link: { screen: "Home" } }),
      createNode("rect", { id: "dot", name: "Rectangle 1", w: 40, h: 40, link: { screen: "Home" } }),
    );
    design.root.push(screen);
    const editor = new Editor(design);
    const host = doc.createElement("div");
    doc.body.replaceChildren(host);
    const jumped: string[] = [];
    const view = createAccessibilityPreview(editor, host, (id) => jumped.push(id));
    const panel = host.querySelector<HTMLElement>(".accessibility-preview")!;
    expect(panel.classList.contains("hidden")).toBe(true);
    view.toggle();
    view.render();
    expect(view.isOpen()).toBe(true);
    expect(panel.classList.contains("hidden")).toBe(false);
    expect(panel.querySelector(".accessibility-summary")?.textContent).toBe("2 focus stops · 1 issue");
    const stops = [...panel.querySelectorAll<HTMLButtonElement>(".accessibility-stop")];
    expect(stops).toHaveLength(2);
    expect(stops[0].textContent).toContain("Buy");
    expect(stops[1].classList.contains("has-issue")).toBe(true);
    stops[0].click();
    expect(editor.selectedIds()).toEqual(["buy"]);
    expect(jumped).toEqual(["buy"]);
    panel.querySelectorAll<HTMLButtonElement>(".accessibility-nav button")[1].click();
    expect(editor.selectedIds()).toEqual(["dot"]);
    expect(jumped).toEqual(["buy", "dot"]);
    panel.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(view.isOpen()).toBe(false);
    expect(panel.classList.contains("hidden")).toBe(true);
  });
});
