import { describe, expect, test } from "bun:test";
import { boundsOf, childPositions, computeLayout, hitTest } from "../src/layout.ts";
import { createDoc, createNode, type DesignDoc, type DesignNode } from "../src/model.ts";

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
    expect([...childPositions(row).values()]).toEqual([{ x: 4, y: 4 }, { x: 34, y: 4 }]);

    row.stack = { dir: "column", gap: 6, pad: 2 };
    expect([...childPositions(row).values()]).toEqual([{ x: 2, y: 2 }, { x: 2, y: 18 }]);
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

describe("boundsOf", () => {
  test("is null for nothing and the union box otherwise", () => {
    expect(boundsOf([])).toBeNull();
    const doc = docWith(
      createNode("rect", { name: "A", x: 10, y: 10, w: 30, h: 20 }),
      createNode("rect", { name: "B", x: 50, y: 0, w: 10, h: 5 }),
    );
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
