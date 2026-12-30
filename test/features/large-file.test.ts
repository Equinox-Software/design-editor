import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { findNode } from "../../src/core/design/tree.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document;
Object.assign(globalThis, { window, document: doc, Event: window.Event });
const { createLargeFileNotice } = await import("../../src/app/files/large-file.ts");

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe("large design notice", () => {
  test("appears for a large design, offers safeguards, waits for drags and remembers dismissal", () => {
    const design = createDoc("Big");
    const screen = createNode("frame", { name: "Home", children: [createNode("rect"), createNode("text"), createNode("rect")] });
    design.root.push(screen);
    const editor = new Editor(design);
    const host = doc.createElement("div");
    doc.body.replaceChildren(host);
    const storage = memory();
    let hidden = 0;
    let focused = 0;
    const notice = createLargeFileNotice(
      editor,
      host,
      {
        hidePanels: () => void (hidden += 1),
        focusLayers: () => void (focused += 1),
      },
      { storage, threshold: 4 },
    );
    const element = host.querySelector<HTMLElement>(".large-file-notice")!;
    notice.render();
    expect(element.classList.contains("hidden")).toBe(false);
    expect(element.textContent).toContain("Large design · 4 layers");
    expect(element.textContent).toContain("Hide panels");
    expect(element.textContent).toContain("Filter layers");
    [...element.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Hide panels")!.click();
    expect(hidden).toBe(1);
    expect(element.classList.contains("hidden")).toBe(true);

    notice.render();
    editor.select([screen.id]);
    editor.beginHistory();
    screen.children = [screen.children[0]];
    editor.touchDoc();
    notice.render();
    expect(element.classList.contains("hidden")).toBe(true); // still pending, keeps old state
    editor.commitHistory();
    editor.touchDoc();
    notice.render();
    expect(element.classList.contains("hidden")).toBe(true);
    expect(findNode(editor.doc.root, screen.id)!.children).toHaveLength(1);

    screen.children = [createNode("rect"), createNode("text"), createNode("rect"), createNode("text")];
    editor.touchDoc();
    notice.render();
    expect(element.classList.contains("hidden")).toBe(false);
    [...element.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Filter layers")!.click();
    expect(focused).toBe(1);
    [...element.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.getAttribute("aria-label") === "Dismiss")!.click();
    expect(element.classList.contains("hidden")).toBe(true);
    notice.render();
    expect(element.classList.contains("hidden")).toBe(true);
    notice.render();
    const fresh = createLargeFileNotice(editor, host, { hidePanels: () => {}, focusLayers: () => {} }, { storage, threshold: 4 });
    fresh.render();
    const notices = host.querySelectorAll<HTMLElement>(".large-file-notice");
    expect([...notices].at(-1)!.classList.contains("hidden")).toBe(true);
  });
});
