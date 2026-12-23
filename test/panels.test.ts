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
const { renderInspector, renderLayers, renderScreens, renderTokens } = await import("../src/panels.ts");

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

describe("screens", () => {
  function flowEditor(): Editor {
    const design = createDoc("flow");
    const login = createNode("frame", { name: "Login", screen: { start: true } });
    login.children.push(createNode("rect", { name: "Go", link: { screen: "Home" } }));
    const home = createNode("frame", { name: "Home" });
    home.children.push(createNode("rect", { name: "Broken", link: { screen: "Nope" } }));
    design.root.push(login, home);
    return new Editor(design);
  }

  test("renders the flow graph, screen cards and issues", () => {
    const editor = flowEditor();
    const container = div();
    const summary = div();
    renderScreens(editor, container, summary, () => {}, () => {});

    expect(summary.textContent).toBe("2 screens · 2 states · 2 links · 1 issues");
    expect(container.querySelector("svg.flow-graph")).not.toBeNull();
    expect(container.querySelectorAll(".flow-node")).toHaveLength(2);
    expect(container.querySelectorAll(".screen-card")).toHaveLength(2);
    const issue = container.querySelector(".flow-issue.error");
    expect(issue).not.toBeNull();
    expect(issue?.textContent).toContain("does not exist");
  });

  test("jumps to the frame or layer behind a click", () => {
    const editor = flowEditor();
    const container = div();
    const jumps: string[] = [];
    renderScreens(editor, container, div(), (id) => jumps.push(id), () => {});

    (container.querySelector(".screen-title") as HTMLButtonElement).click();
    expect(jumps).toEqual([editor.doc.root[0].id]);
    (container.querySelector(".screen-link") as HTMLButtonElement).click();
    expect(jumps).toHaveLength(2);
  });

  test("copies the exports through the hook", () => {
    const editor = flowEditor();
    const container = div();
    const copied: Array<{ text: string; label: string }> = [];
    renderScreens(editor, container, div(), () => {}, (text, label) => copied.push({ text, label }));

    const buttons = [...container.querySelectorAll(".screens-actions button")] as HTMLButtonElement[];
    for (const button of buttons) button.click();
    expect(copied.map((entry) => entry.label)).toEqual(["Mermaid", "flow JSON"]);
    expect(copied[0].text).toStartWith("flowchart LR");
    expect(JSON.parse(copied[1].text).screens).toHaveLength(2);
  });

  test("caches on the document revision", () => {
    const editor = flowEditor();
    const container = div();
    renderScreens(editor, container, div(), () => {}, () => {});
    const graph = container.querySelector("svg.flow-graph");
    renderScreens(editor, container, div(), () => {}, () => {});
    expect(container.querySelector("svg.flow-graph")).toBe(graph);
    editor.update((design) => {
      design.root[1].name = "Dashboard";
    });
    renderScreens(editor, container, div(), () => {}, () => {});
    expect(container.querySelector("svg.flow-graph")).not.toBe(graph);
  });

  test("the inspector shows the Screen section for root frames", () => {
    const editor = flowEditor();
    const container = div();
    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);
    expect(container.textContent).toContain("Start screen");
    const checkbox = container.querySelector(".checkbox-field input") as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
  });

  test("add state duplicates the frame and selects the variant", () => {
    const editor = flowEditor();
    const container = div();
    editor.select([editor.doc.root[0].id]);
    renderInspector(editor, container);
    const input = container.querySelector('input[aria-label="New state name"]') as HTMLInputElement;
    const add = [...container.querySelectorAll("button")].find((button) => button.textContent === "Add state") as HTMLButtonElement;
    input.value = "error";
    add.click();
    expect(editor.doc.root).toHaveLength(3);
    expect(editor.selectedIds()).toEqual([editor.doc.root[2].id]);
    expect(editor.doc.root[2].screen).toEqual({ id: "Login", state: "error" });
  });

  test("the inspector shows the Link section for layers", () => {
    const editor = flowEditor();
    const container = div();
    editor.select([editor.doc.root[0].children[0].id]);
    renderInspector(editor, container);
    expect(container.textContent).toContain("Link");
    expect(container.textContent).toContain("Pick target");
  });
});
