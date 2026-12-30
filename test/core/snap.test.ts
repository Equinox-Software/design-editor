import { describe, expect, test } from "bun:test";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { centeringParent, centerInParent, resizeBox, snapBox, snapTargets } from "../../src/core/geometry/snap.ts";

const CENTERS = { centers: true, edges: false };
const EDGES = { centers: false, edges: true };
const BOTH = { centers: true, edges: true };

test("catches a center within the threshold only, per axis", () => {
  const target = { x: 0, y: 0, w: 200, h: 100 };
  const snap = snapBox({ x: 77, y: 0, w: 40, h: 20 }, [target], 6, CENTERS);
  expect(snap).toEqual({ dx: 3, dy: 0, guides: [{ axis: "x", at: 100, from: 0, to: 100 }] });
  expect(snapBox({ x: 60, y: 0, w: 40, h: 20 }, [target], 6, CENTERS).guides).toEqual([]);
});

test("prefers the closest of several centers", () => {
  const boxes = [
    { x: 0, y: 0, w: 100, h: 10 },
    { x: 4, y: 0, w: 100, h: 10 },
  ];
  expect(snapBox({ x: 43, y: 500, w: 20, h: 20 }, boxes, 6, CENTERS).dx).toBe(1);
});

test("aligns edges, outer and inner, unless switched off", () => {
  const target = { x: 100, y: 0, w: 200, h: 100 };
  expect(snapBox({ x: 103, y: 300, w: 40, h: 20 }, [target], 6, EDGES)).toMatchObject({ dx: -3, guides: [{ axis: "x", at: 100 }] });
  expect(snapBox({ x: 64, y: 300, w: 40, h: 20 }, [target], 6, EDGES)).toMatchObject({ dx: -4, guides: [{ axis: "x", at: 100 }] });
  expect(snapBox({ x: 103, y: 300, w: 40, h: 20 }, [target], 6, CENTERS).guides).toEqual([]);
});

test("a center wins over an equally close edge", () => {
  const target = { x: 0, y: 0, w: 100, h: 10 };
  expect(snapBox({ x: 2, y: 500, w: 100, h: 20 }, [target], 6, BOTH).guides[0].at).toBe(50);
});

test("targets the parent and visible siblings, but nothing inside a stack", () => {
  const moving = createNode("rect", { w: 20, h: 20 });
  const sibling = createNode("rect", { x: 50, w: 20, h: 20 });
  const hidden = createNode("rect", { visible: false });
  const parent = createNode("frame", { x: 100, w: 300, h: 200, children: [moving, sibling, hidden] });
  const doc = createDoc();
  doc.root.push(parent);
  expect(snapTargets(doc, computeLayout(doc), [moving.id]).map((box) => box.x)).toEqual([100, 150]);
  parent.stack = { dir: "row", gap: 0, pad: 0 };
  expect(snapTargets(doc, computeLayout(doc), [moving.id])).toEqual([]);
  expect(centeringParent(doc, moving.id)).toBeNull();
});

test("centers a layer in its parent", () => {
  const node = createNode("rect", { x: 3, y: 5, w: 100, h: 40 });
  const doc = createDoc();
  doc.root.push(createNode("frame", { w: 300, h: 200, children: [node] }));
  centerInParent(doc, node.id, "x");
  expect(node).toMatchObject({ x: 100, y: 5 });
  centerInParent(doc, node.id, "y");
  expect(node.y).toBe(80);
});

describe("resizeBox", () => {
  const start = { x: 100, y: 100, w: 100, h: 50 };
  const free = { dx: 0, dy: 0, keepRatio: false, targets: [], threshold: 6, kinds: { centers: true, edges: true } };

  test("dragging a left or top handle past the opposite side leaves that side in place", () => {
    expect(resizeBox(start, "nw", { ...free, dx: 500, dy: 500 }).box).toEqual({ x: 196, y: 146, w: 4, h: 4 });
    expect(resizeBox(start, "se", { ...free, dx: -500, dy: -500 }).box).toEqual({ x: 100, y: 100, w: 4, h: 4 });
  });

  test("the dragged edge catches an edge of a neighbour and shows the line", () => {
    const { box, guides } = resizeBox(start, "e", { ...free, dx: 47, targets: [{ x: 250, y: 300, w: 80, h: 20 }] });
    expect(box.w).toBe(150);
    expect(guides).toEqual([{ axis: "x", at: 250, from: 100, to: 320 }]);
  });

  test("only the dragged side snaps, from both directions", () => {
    const targets = [{ x: 60, y: 0, w: 43, h: 20 }];
    expect(resizeBox(start, "e", { ...free, dx: 10, targets }).box).toEqual({ ...start, w: 110 });
    expect(resizeBox(start, "w", { ...free, dx: 2, targets }).box).toEqual({ x: 103, y: 100, w: 97, h: 50 });
  });

  test("the layer's center can be put on a neighbour's by its size", () => {
    const { box, guides } = resizeBox(start, "e", { ...free, dx: 57, kinds: { centers: true, edges: false }, targets: [{ x: 130, y: 0, w: 100, h: 20 }] });
    expect(box.w).toBe(160);
    expect(guides[0].at).toBe(180);
  });

  test("proportions stay, driven and snapped by the axis pulled further", () => {
    const { box } = resizeBox(start, "nw", { ...free, dx: -98, dy: -3, keepRatio: true, targets: [{ x: 0, y: 0, w: 10, h: 10 }] });
    expect(box).toEqual({ x: 0, y: 50, w: 200, h: 100 });
  });

  test("a threshold of zero turns snapping off", () => {
    expect(resizeBox(start, "e", { ...free, dx: 49, threshold: 0, targets: [{ x: 250, y: 0, w: 1, h: 1 }] }).box.w).toBe(149);
  });
});
