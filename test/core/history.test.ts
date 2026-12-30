import { describe, expect, test } from "bun:test";
import { Editor } from "../../src/core/editing/state.ts";
import { inferActionLabel } from "../../src/core/editing/history.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { runAgent } from "../../src/features/agent/agent.ts";

function sample() {
  const doc = createDoc("Sample");
  const frame = createNode("frame", {
    id: "frame",
    name: "Home",
    x: 0,
    y: 0,
    w: 390,
    h: 844,
    children: [
      createNode("rect", { id: "a", name: "Button", x: 10, y: 10, w: 120, h: 44, fill: "#4F6BF0" }),
      createNode("text", { id: "b", name: "Title", x: 10, y: 70, w: 200, h: 32, text: "Hello" }),
    ],
  });
  doc.root.push(frame);
  return doc;
}

describe("action labels", () => {
  test("infers common layer and document changes", () => {
    const base = sample();
    const edit = (change: (doc: ReturnType<typeof sample>) => void): string => {
      const after = structuredClone(base);
      change(after);
      return inferActionLabel(base, after);
    };
    expect(
      edit((doc) => {
        doc.root[0].children[0].fill = "#ff0000";
      }),
    ).toBe("Changed fill");
    expect(
      edit((doc) => {
        doc.root[0].children[0].x += 20;
        doc.root[0].children[1].y += 10;
      }),
    ).toBe("Moved 2 layers");
    expect(
      edit((doc) => {
        doc.root[0].children[0].w += 20;
      }),
    ).toBe("Resized 1 layer");
    expect(
      edit((doc) => {
        doc.root[0].children[1].text = "Hi";
      }),
    ).toBe("Edited text");
    expect(
      edit((doc) => {
        doc.root[0].children[0].name = "Primary";
      }),
    ).toBe('Renamed to "Primary"');
    expect(
      edit((doc) => {
        doc.root.push(createNode("rect", { name: "Card" }));
      }),
    ).toBe('Added "Card"');
    expect(
      edit((doc) => {
        doc.root.push(createNode("frame", { name: "Settings" }));
      }),
    ).toBe('Added screen "Settings"');
    expect(
      edit((doc) => {
        doc.root[0].children = [];
      }),
    ).toBe("Deleted 2 layers");
    expect(
      edit((doc) => {
        doc.root[0].children.pop();
      }),
    ).toBe('Deleted "Title"');
    expect(
      edit((doc) => {
        doc.tokens.accent = "#3366FF";
      }),
    ).toBe("Added token accent");
    expect(
      edit((doc) => {
        doc.tokens.accent = "#3366FF";
        doc.comments = [{ id: "c1", x: 1, y: 2, text: "note", author: "me", resolved: false }];
      }),
    ).toBe("Added token accent");
    expect(inferActionLabel(base, structuredClone(base))).toBe("Changed design");
  });

  test("recognizes comments, translations and stacking", () => {
    const base = sample();
    const comments = structuredClone(base);
    comments.comments = [{ id: "c1", x: 1, y: 2, text: "note", author: "me", resolved: false }];
    expect(inferActionLabel(base, comments)).toBe("Edited comments");

    const translations = structuredClone(base);
    translations.jsonforms = { messages: { "a.b": "Text" } };
    expect(inferActionLabel(base, translations)).toBe("Edited translations");

    const layered = structuredClone(base);
    layered.root[0].children[0].stack = { dir: "row", gap: 8, pad: 12 };
    expect(inferActionLabel(base, layered)).toBe("Changed stack");
  });

  test("labels what the local agent does", () => {
    const doc = createDoc("Stack");
    doc.root.push(
      createNode("rect", { id: "one", name: "One", x: 0, y: 0, w: 80, h: 40 }),
      createNode("rect", { id: "two", name: "Two", x: 100, y: 0, w: 80, h: 40 }),
    );
    const result = runAgent("stack row gap 8 pad 16", doc, ["one", "two"]);
    expect(inferActionLabel(doc, result.doc)).toBe("Stacked 2 layers");
  });
});

describe("Editor history timeline", () => {
  test("records labels, exposes the timeline and jumps to a step", () => {
    const state = new Editor(sample());
    expect(state.history()).toEqual([{ index: 0, label: "Start", time: null, current: true }]);
    expect(state.historyIndex()).toBe(0);

    state.update((doc) => {
      doc.root[0].children[0].fill = "#ff0000";
    });
    state.update((doc) => {
      doc.root[0].children[0].x += 10;
    }, "Nudged the button");
    const timeline = state.history();
    expect(timeline.map((item) => item.label)).toEqual(["Start", "Changed fill", "Nudged the button"]);
    expect(timeline[2]).toMatchObject({ index: 2, current: true });
    expect(typeof timeline[1].time).toBe("number");
    expect(state.historyIndex()).toBe(2);

    state.undo();
    expect(state.historyIndex()).toBe(1);
    expect(state.history().map((item) => [item.label, item.current])).toEqual([
      ["Start", false],
      ["Changed fill", true],
      ["Nudged the button", false],
    ]);
    expect(state.history()[2]).toMatchObject({ index: 2, current: false });

    state.jumpToHistory(2);
    expect(state.historyIndex()).toBe(2);
    expect(state.doc.root[0].children[0]).toMatchObject({ x: 20, fill: "#ff0000" });

    let emits = 0;
    state.onChange(() => {
      emits += 1;
    });
    expect(state.jumpToHistory(0)).toBe(true);
    expect(emits).toBe(1);
    expect(state.doc.root[0].children[0]).toMatchObject({ x: 10, fill: "#4F6BF0" });
    expect(state.canRedo()).toBe(true);
    expect(state.historyIndex()).toBe(0);
    expect(state.jumpToHistory(1)).toBe(true);
    expect(state.historyIndex()).toBe(1);
    expect(state.jumpToHistory(99)).toBe(true);
    expect(state.historyIndex()).toBe(2);
    expect(state.jumpToHistory(2)).toBe(false);
  });

  test("replaceDoc and begin/commit history keep explicit labels and files", () => {
    const state = new Editor(sample());
    const fileA = { project: "p", path: "a.slate", version: null, saved: null };
    const fileB = { project: "p", path: "b.slate", version: null, saved: null };
    state.file = fileA;
    const fresh = createDoc("Fresh");
    state.replaceDoc(fresh, { label: "Imported form" });
    expect(state.history().at(-1)).toMatchObject({ label: "Imported form", current: true });
    state.undo();
    expect(state.file).toBe(fileA);

    state.replaceDoc(createDoc("Other"), { file: fileB });
    expect(state.history().at(-1)).toMatchObject({ label: "Opened design" });
    expect(state.file).toBe(fileB);
    state.undo();
    expect(state.file).toBe(fileA);

    state.beginHistory();
    state.doc.tokens.primary = "#112233";
    state.commitHistory("Set the palette");
    expect(state.history().at(-1)).toMatchObject({ label: "Set the palette" });
  });
});
