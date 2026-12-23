import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createDoc, createNode } from "../src/model.ts";
import { Editor } from "../src/state.ts";

// panels.ts builds real elements - give it a DOM without a browser.
function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  return window.document as unknown as Document;
}
const doc = setupDom();
const { renderInspector, renderLayers, renderTokens } = await import("../src/panels.ts");

function makeEditor(): Editor {
  const design = createDoc("panels");
  design.tokens = { ink: "#111111", paper: "#ffffff" };
  const frame = createNode("frame", { name: "Frame", w: 100, h: 100 });
  frame.children.push(createNode("text", { name: "Label", text: "a", w: 10, h: 10 }));
  design.root.push(frame);
  return new Editor(design);
}

const div = (): HTMLElement => doc.createElement("div");

describe("panel caching", () => {
  test("layers skips unchanged state and rebuilds after a document change", () => {
    const editor = makeEditor();
    const container = div();
    renderLayers(editor, container);
    const row = container.querySelector(".layer-row");

    renderLayers(editor, container);
    expect(container.querySelector(".layer-row")).toBe(row);

    editor.update((design) => {
      design.root[0].name = "Renamed";
    });
    renderLayers(editor, container);
    expect(container.querySelector(".layer-row")).not.toBe(row);
  });

  test("layers rebuilds when the selection changes", () => {
    const editor = makeEditor();
    const container = div();
    const frame = editor.doc.root[0];
    renderLayers(editor, container);
    expect(container.querySelector(`[data-id="${frame.id}"]`)?.classList.contains("selected")).toBe(false);

    editor.select([frame.id]);
    renderLayers(editor, container);
    expect(container.querySelector(`[data-id="${frame.id}"]`)?.classList.contains("selected")).toBe(true);
  });

  test("the inspector caches per selection and document revision", () => {
    const editor = makeEditor();
    const container = div();
    editor.select([editor.doc.root[0].children[0].id]);
    renderInspector(editor, container);
    const title = container.querySelector(".insp-title");

    renderInspector(editor, container);
    expect(container.querySelector(".insp-title")).toBe(title);

    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);
    expect(container.querySelector(".insp-title")).not.toBe(title);
  });

  test("tokens rebuilds only after a token change", () => {
    const editor = makeEditor();
    const container = div();
    renderTokens(editor, container);
    const row = container.querySelector(".token-row");

    renderTokens(editor, container);
    expect(container.querySelector(".token-row")).toBe(row);

    editor.update((design) => {
      design.tokens.ink = "#222222";
    });
    renderTokens(editor, container);
    expect(container.querySelector(".token-row")).not.toBe(row);
  });

  test("containers have their own cache", () => {
    const editor = makeEditor();
    const first = div();
    const second = div();
    renderLayers(editor, first);
    renderLayers(editor, second);
    expect(first.children.length).toBeGreaterThan(0);
    expect(second.children.length).toBeGreaterThan(0);
  });
});
