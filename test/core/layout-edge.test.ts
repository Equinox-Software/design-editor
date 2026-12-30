import { describe, expect, test } from "bun:test";
import { computeLayout, updateLayout } from "../../src/core/geometry/layout.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";
import { constrainSize, hugHeight, hugWidth } from "../../src/core/geometry/sizing.ts";
import { hitTest } from "../../src/core/geometry/hit-test.ts";
import { stackChildBoxes } from "../../src/core/geometry/stack-layout.ts";

function docWith(...nodes: ReturnType<typeof createNode>[]): DesignDoc {
  const doc = createDoc("edge");
  doc.root.push(...nodes);
  return doc;
}

describe("stack and hug edge cases", () => {
  test("an empty frame with hug sizing takes exactly its padding", () => {
    const frame = createNode("frame", {
      name: "Empty",
      sizing: { x: "hug", y: "hug" },
      stack: { dir: "row", gap: 10, pad: 8, padLeft: 20, padRight: 12, padTop: 6, padBottom: 14 },
    });
    expect(hugWidth(frame)).toBe(32);
    expect(hugHeight(frame, 100)).toBe(20);
    const layout = computeLayout(docWith(frame));
    expect(layout.get(frame.id)).toMatchObject({ w: 32, h: 20 });
  });

  test("invisible children do not contribute to hug, layout or stack boxes", () => {
    const visible = createNode("rect", { name: "Visible", w: 30, h: 20 });
    const hidden = createNode("rect", { name: "Hidden", w: 100, h: 100, visible: false });
    const frame = createNode("frame", { name: "Frame", stack: { dir: "row", gap: 6, pad: 4 }, children: [visible, hidden] });
    frame.sizing = { x: "hug", y: "hug" };
    expect(hugWidth(frame)).toBe(4 + 30 + 4);
    expect(hugHeight(frame, 100)).toBe(4 + 20 + 4);
    const boxes = stackChildBoxes(frame, 100, 100);
    expect(boxes.get(hidden.id)).toMatchObject({ x: 4, y: 4 });
    const layout = computeLayout(docWith(frame));
    expect(layout.get(frame.id)).toMatchObject({ w: 38, h: 28 });
  });

  test("wrapping rows split children and grow their hug height", () => {
    const a = createNode("rect", { name: "A", w: 60, h: 20 });
    const b = createNode("rect", { name: "B", w: 60, h: 30 });
    const c = createNode("rect", { name: "C", w: 60, h: 20 });
    const row = createNode("frame", {
      name: "Row",
      w: 170,
      stack: { dir: "row", gap: 10, pad: 10, wrap: true },
      children: [a, b, c],
    });
    const boxes = stackChildBoxes(row, 170, hugHeight(row, 170));
    expect([boxes.get(a.id)?.y, boxes.get(b.id)?.y, boxes.get(c.id)?.y]).toEqual([10, 10, 50]);
    expect(boxes.get(c.id)?.x).toBe(10);
    // 10 top + max(20,30) first line + 10 gap + 20 second line + 10 bottom
    expect(hugHeight(row, 170)).toBe(10 + 30 + 10 + 20 + 10);
    row.sizing = { y: "hug" };
    const layout = computeLayout(docWith(row));
    expect(layout.get(row.id)?.h).toBe(80);
    expect(layout.get(c.id)).toMatchObject({ x: 10, y: 50 });
  });

  test("column fill children share the remaining height, respecting min and max", () => {
    const fixed = createNode("rect", { name: "Fixed", h: 20 });
    const fill = createNode("rect", { name: "Fill", h: 10, sizing: { y: "fill" }, minH: 30, maxH: 50 });
    const frame = createNode("frame", { name: "Column", w: 100, h: 200, stack: { dir: "column", gap: 10, pad: 10 }, children: [fixed, fill] });
    const boxes = stackChildBoxes(frame, 100, 200);
    // available = 200 - 20 pad - 10 gap - 20 fixed = 150, clamped to max 50
    expect(boxes.get(fill.id)?.h).toBe(50);
    const tight = createNode("frame", { name: "Tight", w: 100, h: 80, stack: { dir: "column", gap: 10, pad: 10 }, children: [fixed, fill] });
    // available = 80 - 20 - 10 - 20 = 30 -> minH 30
    expect(stackChildBoxes(tight, 100, 80).get(fill.id)?.h).toBe(30);
  });

  test("nested stacks resolve fill, hug and alignment together", () => {
    const label = createNode("text", { name: "Label", text: "Hello", fontSize: 16, sizing: { x: "hug", y: "hug" } });
    const button = createNode("frame", { name: "Button", sizing: { x: "fill", y: "hug" }, stack: { dir: "row", gap: 4, pad: 8 }, children: [label] });
    const column = createNode("frame", { name: "Column", w: 200, h: 160, stack: { dir: "column", gap: 12, pad: 16 }, children: [button] });
    const layout = computeLayout(docWith(column));
    expect(layout.get(button.id)?.w).toBe(200 - 32);
    expect(layout.get(button.id)?.h).toBe(8 + hugHeight(label, hugWidth(label)) + 8);
    expect(layout.get(label.id)?.x).toBe(16 + 8);
  });

  test("constraints preserve requested zero sizes when no minimum is set", () => {
    const node = createNode("rect", { w: 0, h: 0 });
    expect(constrainSize(node, 0, 0)).toEqual({ w: 0, h: 0 });
    const capped = createNode("rect", { w: 0, h: 0, maxW: 50, minW: 20, minH: 10, maxH: 30 });
    expect(constrainSize(capped, 0, 0)).toEqual({ w: 20, h: 10 });
    expect(constrainSize(capped, 100, 100)).toEqual({ w: 50, h: 30 });
    // When min is larger than max, the minimum wins instead of inverting.
    expect(constrainSize(createNode("rect", { minW: 80, maxW: 40 }), 10, 10).w).toBe(80);
  });

  test("hit testing respects nested clipping and unclipped frames", () => {
    const deep = createNode("rect", { name: "Deep", x: 120, y: 10, w: 50, h: 20 });
    const inner = createNode("frame", { name: "Inner", x: 0, y: 0, w: 100, h: 50, children: [deep] });
    const outer = createNode("frame", { name: "Outer", x: 0, y: 0, w: 200, h: 100, clip: false, children: [inner] });
    const doc = docWith(outer);
    const layout = computeLayout(doc);
    // Inner clips its children, so the point outside it picks nothing newer than Outer.
    expect(hitTest(layout, doc, 130, 20)?.node.id).toBe(outer.id);
    inner.clip = false;
    const open = computeLayout(doc);
    expect(hitTest(open, doc, 130, 20)?.node.id).toBe(deep.id);
  });
});

describe("incremental layout edge cases", () => {
  test("adding and removing roots keeps untouched entries and resolves new ones", () => {
    const a = createNode("frame", { name: "A", w: 100, h: 100 });
    const b = createNode("frame", { name: "B", x: 200, w: 100, h: 100 });
    const doc = docWith(a, b);
    const before = computeLayout(doc);
    const c = createNode("frame", { name: "C", x: 400, w: 50, h: 50, children: [createNode("rect", { name: "Child", w: 10, h: 10 })] });
    doc.root.push(c);
    const after = updateLayout(doc, before, new Set([c.id]));
    expect(after.get(a.id)).toBe(before.get(a.id));
    expect(after.get(b.id)).toBe(before.get(b.id));
    expect(after.get(c.id)).toMatchObject({ x: 400, y: 0 });
    expect(after.get(c.children[0].id)).toMatchObject({ x: 400, y: 0 });
    // Removing a root drops its entries.
    doc.root.splice(1, 1);
    const removed = updateLayout(doc, after, new Set([b.id]));
    expect(removed.has(b.id)).toBe(false);
    expect(removed.has(c.id)).toBe(true);
    expect(removed.get(a.id)).toBe(before.get(a.id));
  });

  test("removing one root and adding another in the same step keeps the untouched roots", () => {
    const a = createNode("frame", { name: "A", w: 100, h: 100 });
    const b = createNode("frame", { name: "B", x: 200, w: 100, h: 100 });
    const doc = docWith(a, b);
    const before = computeLayout(doc);
    const c = createNode("frame", { name: "C", x: 400, w: 60, h: 60 });
    doc.root.splice(1, 1, c);
    // Only the removed root is named; the new root still has to be laid out.
    const after = updateLayout(doc, before, new Set([b.id]));
    expect(after.has(b.id)).toBe(false);
    expect(after.get(a.id)).toBe(before.get(a.id));
    expect(after.get(c.id)).toMatchObject({ x: 400, y: 0, w: 60, h: 60 });
  });

  test("a changed descendant resolves its root and falls back for unknown ids", () => {
    const root = createNode("frame", {
      name: "Root",
      w: 200,
      h: 200,
      stack: { dir: "row", gap: 10, pad: 10 },
      children: [createNode("rect", { name: "A", w: 50, h: 50 }), createNode("rect", { name: "B", w: 50, h: 50, sizing: { x: "fill" } })],
    });
    const other = createNode("frame", { name: "Other", x: 300, w: 100, h: 100 });
    const doc = docWith(root, other);
    const before = computeLayout(doc);
    root.children[1].sizing = { x: "fixed" };
    const after = updateLayout(doc, before, new Set([root.children[1].id]));
    expect(after.get(other.id)).toBe(before.get(other.id));
    expect(after.get(root.children[1].id)?.w).toBe(50);
    const fallback = updateLayout(doc, before, new Set(["completely-unknown"]));
    expect(fallback.get(root.id)).not.toBe(before.get(root.id));
    expect(fallback.get(other.id)).toMatchObject({ x: 300, w: 100 });
  });

  test("layout entries include parent, depth, root id and resolved sizes", () => {
    const child = createNode("rect", { name: "Child", x: 5, y: 8, w: 20, h: 10 });
    const root = createNode("frame", { name: "Root", x: 10, y: 20, w: 100, h: 80, children: [child] });
    const layout = computeLayout(docWith(root));
    expect(layout.get(child.id)).toMatchObject({ parentId: root.id, rootId: root.id, depth: 1, x: 15, y: 28, w: 20, h: 10 });
  });
});
