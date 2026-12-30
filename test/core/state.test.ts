import { describe, expect, test } from "bun:test";
import { Editor } from "../../src/core/editing/state.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";

function editor(): Editor {
  const doc = createDoc("state");
  const frame = createNode("frame", { name: "Frame", w: 100, h: 100 });
  frame.children.push(createNode("text", { name: "Label", text: "a", w: 10, h: 10 }));
  doc.root.push(frame);
  return new Editor(doc);
}

describe("Editor history", () => {
  test("one update is one undo step, and redo replays it", () => {
    const state = editor();
    const before = state.doc.root[0].name;

    state.update((doc) => {
      doc.root[0].name = "Renamed";
    });
    expect(state.doc.root[0].name).toBe("Renamed");
    expect(state.canUndo()).toBe(true);

    state.undo();
    expect(state.doc.root[0].name).toBe(before);
    expect(state.canRedo()).toBe(true);

    state.redo();
    expect(state.doc.root[0].name).toBe("Renamed");
  });

  test("a whole drag is one step: begin/commit around many mutations", () => {
    const state = editor();
    state.beginHistory();
    for (let i = 1; i <= 5; i++) {
      state.doc.root[0].x = i;
      state.beginHistory(); // a nested begin does not reset the snapshot
      state.commitHistory(); // nor does it commit early
    }
    state.commitHistory();

    state.undo();
    expect(state.doc.root[0].x).toBe(0);
    expect(state.canUndo()).toBe(false);
  });

  test("a new update clears the redo stack", () => {
    const state = editor();
    state.update((doc) => {
      doc.root[0].name = "One";
    });
    state.undo();
    expect(state.canRedo()).toBe(true);
    state.update((doc) => {
      doc.root[0].name = "Two";
    });
    expect(state.canRedo()).toBe(false);
  });

  test("no-op updates are not recorded", () => {
    const state = editor();
    state.update(() => {});
    expect(state.canUndo()).toBe(false);
  });

  test("undo prunes selections of nodes that no longer exist", () => {
    const state = editor();
    const label = state.doc.root[0].children[0];
    state.select([label.id]);

    state.update((doc) => {
      doc.root[0].children = [];
    });
    state.undo();
    expect(state.selectedIds()).toEqual([label.id]);

    state.redo();
    expect(state.selectedIds()).toEqual([]);
  });

  test("replaceDoc without history resets the document and selection but keeps the stacks", () => {
    const state = editor();
    state.update((doc) => {
      doc.root[0].name = "Changed";
    });
    const fresh = createDoc("fresh");
    state.select(["whatever"]);

    state.replaceDoc(fresh, { history: false });
    expect(state.doc.name).toBe("fresh");
    expect(state.selectedIds()).toEqual([]);
    expect(state.canUndo()).toBe(true); // the earlier step is still there
  });
});

describe("Editor selection and listeners", () => {
  test("select, toggle and clear keep the set consistent", () => {
    const state = editor();
    state.select(["a", "b"]);
    expect(state.selectedIds()).toEqual(["a", "b"]);
    state.toggleSelect("a");
    expect(state.selectedIds()).toEqual(["b"]);
    state.toggleSelect("c");
    expect(state.selectedIds()).toEqual(["b", "c"]);
    state.clearSelection();
    expect(state.selectedIds()).toEqual([]);
  });

  test("listeners are notified on changes and stop after unsubscribe", () => {
    const state = editor();
    let calls = 0;
    const off = state.onChange(() => {
      calls++;
    });
    state.select(["x"]);
    expect(calls).toBe(1);
    off();
    state.select(["y"]);
    expect(calls).toBe(1);
  });
});

describe("Editor render bookkeeping", () => {
  test("docRevision tracks every document change", () => {
    const state = editor();
    const start = state.docRevision;
    state.update((doc) => {
      doc.root[0].name = "A";
    });
    expect(state.docRevision).toBe(start + 1);
    state.touchDoc();
    expect(state.docRevision).toBe(start + 2);
    state.undo();
    expect(state.docRevision).toBe(start + 3);
    state.redo();
    expect(state.docRevision).toBe(start + 4);
    state.replaceDoc(createDoc("fresh"));
    expect(state.docRevision).toBe(start + 5);
    state.replaceDoc(createDoc("fresh 2"), { history: false });
    expect(state.docRevision).toBe(start + 6);
  });

  test("layout only re-resolves the drag's changed root and reuses the rest", () => {
    const state = editor();
    const other = createNode("frame", { name: "Other", w: 80, h: 80 });
    other.children.push(createNode("rect", { name: "Other child", w: 20, h: 20 }));
    state.doc.root.push(other);
    const before = state.layout();
    const untouched = before.get(other.id);
    const untouchedChild = before.get(other.children[0].id);
    let during: ReturnType<Editor["layout"]> | null = null;
    state.onChange(() => {
      during = state.layout();
    });
    state.doc.root[0].x = 30;
    state.touchDoc(new Set([state.doc.root[0].id]));
    expect(during!.get(other.id)).toBe(untouched);
    expect(during!.get(other.children[0].id)).toBe(untouchedChild);
    expect(during!.get(state.doc.root[0].id)).toMatchObject({ x: 30, y: 0 });
  });

  test("a step that names its root resolves only that one, and undo everything", () => {
    const design = createDoc("Two screens");
    design.root.push(...["a", "b"].map((id) => createNode("frame", { id, w: 100, h: 100, children: [createNode("rect", { id: `${id}1`, w: 10, h: 10 })] })));
    const editor = new Editor(design);
    const before = editor.layout();
    let after = before;
    const announced: Array<ReadonlySet<string> | null> = [];
    const stop = editor.onChange(() => {
      announced.push(editor.changedRoots);
      after = editor.layout();
    });
    editor.update((doc) => void (doc.root[0].children[0].x += 5), undefined, new Set(["a"]));
    expect(announced).toEqual([new Set(["a"])]);
    expect(after.get("b1")).toBe(before.get("b1"));
    expect(after.get("a1")!.x).toBe(before.get("a1")!.x + 5);
    editor.undo();
    expect(announced.at(-1)).toBeNull();
    expect(after.get("a1")!.x).toBe(before.get("a1")!.x);
    stop();
  });

  test("a step that copies of a component follow can be anywhere", () => {
    const design = createDoc("Copies");
    const main = createNode("frame", { id: "main", master: "Card", children: [createNode("rect", { id: "part", w: 10, h: 10 })] });
    const copy = createNode("frame", { id: "copy", instance: "Card", children: [createNode("rect", { id: "copied", part: "part", w: 10, h: 10 })] });
    design.root.push(main, copy);
    const editor = new Editor(design);
    editor.layout();
    const announced: Array<ReadonlySet<string> | null> = [];
    editor.onChange(() => announced.push(editor.changedRoots));
    editor.update((doc) => void (doc.root[0].children[0].w = 50), undefined, new Set(["main"]));
    expect(announced.at(-1)).toBeNull();
    expect(editor.layout().get("copied")!.w).toBe(50);
  });

  test("isPending is true between begin and commit", () => {
    const state = editor();
    expect(state.isPending()).toBe(false);
    state.beginHistory();
    expect(state.isPending()).toBe(true);
    state.commitHistory();
    expect(state.isPending()).toBe(false);
  });
});
