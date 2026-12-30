import { describe, expect, test } from "bun:test";
import { computeLayout, updateLayout } from "../../src/core/geometry/layout.ts";
import { createDoc, createNode, type DesignDoc, type DesignNode } from "../../src/core/design/model.ts";
import { boundsOf } from "../../src/core/geometry/box.ts";
import { childPositions } from "../../src/core/geometry/stack-layout.ts";
import { fitView } from "../../src/core/geometry/camera.ts";
import { hitTest } from "../../src/core/geometry/hit-test.ts";

function docWith(...nodes: DesignNode[]): DesignDoc {
  const doc = createDoc("layout");
  doc.root.push(...nodes);
  return doc;
}

describe("computeLayout", () => {
  test("resolves nested coordinates to world space with depth and parent", () => {
    const title = createNode("text", { name: "Title", text: "Hi", x: 5, y: 6, w: 40, h: 10 });
    const card = createNode("frame", { name: "Card", x: 10, y: 20, w: 100, h: 80, children: [title] });
    const layout = computeLayout(docWith(card));

    expect(layout.get(card.id)).toMatchObject({ x: 10, y: 20, depth: 0, parentId: null });
    expect(layout.get(title.id)).toMatchObject({ x: 15, y: 26, depth: 1, parentId: card.id, w: 40, h: 10 });
  });

  test("stack layouts place children with padding and gap", () => {
    const a = createNode("rect", { name: "A", w: 20, h: 10 });
    const b = createNode("rect", { name: "B", w: 30, h: 10 });
    const row = createNode("frame", { name: "Row", x: 0, y: 0, w: 100, h: 20, children: [a, b] });
    row.stack = { dir: "row", gap: 10, pad: 4 };
    expect([...childPositions(row).values()]).toEqual([
      { x: 4, y: 4 },
      { x: 34, y: 4 },
    ]);

    row.stack = { dir: "column", gap: 6, pad: 2 };
    expect([...childPositions(row).values()]).toEqual([
      { x: 2, y: 2 },
      { x: 2, y: 18 },
    ]);
  });

  test("invisible children take no stack space", () => {
    const a = createNode("rect", { name: "A", w: 20, h: 10 });
    const hidden = createNode("rect", { name: "Hidden", w: 20, h: 10, visible: false });
    const b = createNode("rect", { name: "B", w: 20, h: 10 });
    const row = createNode("frame", { name: "Row", w: 100, h: 20, children: [a, hidden, b] });
    row.stack = { dir: "row", gap: 5, pad: 0 };

    const positions = childPositions(row);
    expect(positions.get(a.id)).toEqual({ x: 0, y: 0 });
    // The hidden child is skipped by the cursor: B sits right after A.
    expect(positions.get(b.id)).toEqual({ x: 25, y: 0 });
    expect(positions.has(hidden.id)).toBe(true);
  });

  test("without a stack, children keep their own local position", () => {
    const a = createNode("rect", { name: "A", x: 7, y: 9, w: 1, h: 1 });
    const frame = createNode("frame", { name: "F", children: [a] });
    expect(childPositions(frame).get(a.id)).toEqual({ x: 7, y: 9 });
  });
});

describe("incremental layout", () => {
  function twoRoots() {
    const a = createNode("frame", {
      name: "A",
      x: 0,
      y: 0,
      w: 100,
      h: 100,
      children: [createNode("text", { name: "A1", text: "a", x: 5, y: 6, w: 40, h: 10 })],
    });
    const b = createNode("frame", {
      name: "B",
      x: 200,
      y: 0,
      w: 100,
      h: 100,
      children: [createNode("text", { name: "B1", text: "b", x: 7, y: 8, w: 40, h: 10 })],
    });
    return { doc: docWith(a, b), a, b };
  }

  test("reuses untouched root entries and resolves the changed subtree", () => {
    const { doc, a, b } = twoRoots();
    const before = computeLayout(doc);
    a.children[0].x = 20;
    const after = updateLayout(doc, before, new Set([a.id]));
    expect(after.get(b.id)).toBe(before.get(b.id));
    expect(after.get(b.children[0].id)).toBe(before.get(b.children[0].id));
    expect(after.get(a.id)).not.toBe(before.get(a.id));
    expect(after.get(a.children[0].id)).toMatchObject({ x: 20, y: 6, parentId: a.id });
    expect(after.get(a.id)?.rootId).toBe(a.id);
  });

  test("a changed nested id resolves to its root; removed roots disappear", () => {
    const { doc, a, b } = twoRoots();
    const before = computeLayout(doc);
    b.children[0].x = 30;
    const afterChild = updateLayout(doc, before, new Set([b.children[0].id]));
    expect(afterChild.get(a.id)).toBe(before.get(a.id));
    expect(afterChild.get(b.children[0].id)).toMatchObject({ x: 230, y: 8 });

    doc.root = [a];
    const afterRemoved = updateLayout(doc, before, new Set([a.id]));
    expect(afterRemoved.has(b.id)).toBe(false);
    expect(afterRemoved.has(b.children[0].id)).toBe(false);
  });

  test("falls back to a full layout for unknown roots", () => {
    const { doc } = twoRoots();
    const before = computeLayout(doc);
    doc.root[0].x = 10;
    const after = updateLayout(doc, before, new Set(["missing-id"]));
    expect(after.get(doc.root[0].id)).toMatchObject({ x: 10, y: 0 });
  });
});

describe("boundsOf", () => {
  test("is null for nothing and the union box otherwise", () => {
    expect(boundsOf([])).toBeNull();
    const doc = docWith(createNode("rect", { name: "A", x: 10, y: 10, w: 30, h: 20 }), createNode("rect", { name: "B", x: 50, y: 0, w: 10, h: 5 }));
    const layout = computeLayout(doc);
    expect(boundsOf([...layout.values()])).toEqual({ x: 10, y: 0, w: 50, h: 30 });
  });
});

describe("hitTest", () => {
  test("the deepest, topmost node under the point wins", () => {
    const label = createNode("text", { name: "Label", text: "x", x: 10, y: 10, w: 50, h: 20 });
    const button = createNode("frame", { name: "Button", x: 0, y: 0, w: 100, h: 60, children: [label] });
    const doc = docWith(button);
    const layout = computeLayout(doc);

    expect(hitTest(layout, doc, 20, 20)?.node.id).toBe(label.id);
    expect(hitTest(layout, doc, 90, 50)?.node.id).toBe(button.id);
    expect(hitTest(layout, doc, 500, 500)).toBeNull();
  });

  test("later siblings are on top; invisible nodes are skipped", () => {
    const bottom = createNode("rect", { name: "Bottom", x: 0, y: 0, w: 50, h: 50 });
    const hidden = createNode("rect", { name: "Hidden", x: 0, y: 0, w: 50, h: 50, visible: false });
    const top = createNode("rect", { name: "Top", x: 10, y: 10, w: 50, h: 50 });
    const doc = docWith(bottom, hidden, top);
    const layout = computeLayout(doc);

    expect(hitTest(layout, doc, 20, 20)?.node.id).toBe(top.id);
    expect(hitTest(layout, doc, 5, 5)?.node.id).toBe(bottom.id);
  });

  test("frames clip their children: outside the frame nothing of it is hittable", () => {
    const spill = createNode("rect", { name: "Spill", x: 150, y: 0, w: 100, h: 40 });
    const frame = createNode("frame", { name: "Frame", x: 0, y: 0, w: 100, h: 40, children: [spill] });
    const doc = docWith(frame);
    const layout = computeLayout(doc);

    // The child's rect extends past the frame, but the frame clips it.
    expect(hitTest(layout, doc, 180, 20)).toBeNull();
  });
});

describe("fitView", () => {
  test("an empty document keeps the default camera", () => {
    const empty = createDoc("empty");
    expect(fitView(empty, computeLayout(empty), 1000, 800)).toEqual({ zoom: 1, panX: 48, panY: 48 });
  });

  test("a small document is clamped to at most 1.5x and centered", () => {
    const design = createDoc("small");
    design.root.push(createNode("rect", { name: "Box", x: 0, y: 0, w: 100, h: 100 }));
    const fitted = fitView(design, computeLayout(design), 1000, 800);

    expect(fitted.zoom).toBe(1.5);
    expect(fitted.panX).toBe((1000 - 100 * 1.5) / 2);
    expect(fitted.panY).toBe((800 - 100 * 1.5) / 2);
  });

  test("a huge document shrinks but never below 0.05", () => {
    const design = createDoc("huge");
    design.root.push(createNode("rect", { name: "Box", x: 0, y: 0, w: 1_000_000, h: 10 }));
    expect(fitView(design, computeLayout(design), 800, 600).zoom).toBe(0.05);
  });
});
