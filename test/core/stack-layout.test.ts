import { describe, expect, test } from "bun:test";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { createDoc, createNode, textOfNode, type DesignDoc, clipsContent } from "../../src/core/design/model.ts";
import { constrainSize, hugHeight, hugWidth, stackPadding } from "../../src/core/geometry/sizing.ts";
import { hitTest } from "../../src/core/geometry/hit-test.ts";

function docWith(node: ReturnType<typeof createNode>): DesignDoc {
  const doc = createDoc("stack");
  doc.root.push(node);
  return doc;
}

describe("stack sizing, alignment and padding", () => {
  test("fill children share free space and fixed children stay fixed", () => {
    const a = createNode("rect", { name: "A", w: 50, h: 20 });
    const b = createNode("rect", { name: "B", w: 100, h: 20, sizing: { x: "fill" } });
    const c = createNode("rect", { name: "C", w: 50, h: 20 });
    const row = createNode("frame", { name: "Row", w: 300, h: 60, stack: { dir: "row", gap: 10, pad: 10 }, children: [a, b, c] });
    const layout = computeLayout(docWith(row));
    expect(layout.get(a.id)?.w).toBe(50);
    expect(layout.get(b.id)?.w).toBe(160); // 300 - 20 pad - 20 gap - 100 fixed
    expect(layout.get(c.id)?.w).toBe(50);
    expect(layout.get(b.id)?.x).toBe(70);
  });

  test("fill children in a column share remaining height and can be clamped", () => {
    const a = createNode("rect", { name: "A", h: 40 });
    const b = createNode("rect", { name: "B", h: 10, sizing: { y: "fill" }, maxH: 80 });
    const column = createNode("frame", { name: "Column", w: 120, h: 300, stack: { dir: "column", gap: 10, pad: 10 }, children: [a, b] });
    const layout = computeLayout(docWith(column));
    // free height = 300 - 20 pad - 10 gap - 40 = 230, clamped to maxH 80
    expect(layout.get(b.id)?.h).toBe(80);
  });

  test("hug frames and text size to their content", () => {
    const label = createNode("text", { name: "Label", text: "Hello", fontSize: 16, fontWeight: 400, sizing: { x: "hug", y: "hug" } });
    const row = createNode("frame", {
      name: "Row",
      stack: { dir: "row", gap: 8, pad: 6 },
      sizing: { x: "hug", y: "hug" },
      children: [label],
    });
    const doc = docWith(row);
    const layout = computeLayout(doc);
    const expectedW = 6 + hugWidth(label) + 6;
    const expectedH = 6 + hugHeight(label, hugWidth(label)) + 6;
    expect(layout.get(row.id)?.w).toBe(expectedW);
    expect(layout.get(row.id)?.h).toBe(expectedH);
    expect(layout.get(label.id)?.w).toBe(hugWidth(label));
    expect(hugWidth(label)).toBeGreaterThan(30);
    expect(hugHeight(label, 200)).toBeCloseTo(16 * 1.3);
  });

  test("alignment and justification place children inside a row", () => {
    const a = createNode("rect", { name: "A", w: 40, h: 20 });
    const b = createNode("rect", { name: "B", w: 40, h: 20 });
    const row = createNode("frame", {
      name: "Row",
      x: 0,
      y: 0,
      w: 220,
      h: 80,
      stack: { dir: "row", gap: 10, pad: 10, align: "center", justify: "between" },
      children: [a, b],
    });
    const layout = computeLayout(docWith(row));
    // inner width 200, items 80, gap 10, free 110 -> between pushes B to the right edge
    expect(layout.get(a.id)).toMatchObject({ x: 10, y: 30, w: 40, h: 20 });
    expect(layout.get(b.id)).toMatchObject({ x: 170, y: 30, w: 40, h: 20 });
    row.stack = { dir: "row", gap: 10, pad: 10, align: "center", justify: "center" };
    const centered = computeLayout(docWith(row));
    expect(centered.get(a.id)?.x).toBe(65);
    expect(centered.get(b.id)?.x).toBe(115);
    row.stack = { dir: "row", gap: 10, pad: 10, align: "stretch" };
    const stretched = computeLayout(docWith(row));
    expect(stretched.get(a.id)).toMatchObject({ y: 10, h: 60 });
  });

  test("per-side padding and stretch alignment in columns", () => {
    const child = createNode("rect", { name: "Child", w: 20, h: 20 });
    const column = createNode("frame", {
      name: "Column",
      w: 200,
      h: 150,
      stack: { dir: "column", gap: 5, pad: 4, padTop: 20, padLeft: 30, align: "stretch" },
      children: [child],
    });
    const layout = computeLayout(docWith(column));
    expect(stackPadding(column.stack!)).toEqual({ top: 20, right: 4, bottom: 4, left: 30 });
    expect(layout.get(child.id)).toMatchObject({ x: 30, y: 20, w: 166, h: 20 });
  });

  test("constraints clamp node dimensions", () => {
    const node = createNode("rect", { w: 300, h: 10, minW: 50, maxW: 200, minH: 30, maxH: 40 });
    expect(constrainSize(node, 300, 10)).toEqual({ w: 200, h: 30 });
    expect(constrainSize(node, 100, 50)).toEqual({ w: 100, h: 40 });
    const doc = docWith(createNode("rect", { name: "Box", w: 500, h: 500, maxW: 120 }));
    expect(computeLayout(doc).get(doc.root[0].id)).toMatchObject({ w: 120, h: 500 });
  });

  test("clip toggle controls hit testing of children outside a frame", () => {
    const spill = createNode("rect", { name: "Spill", x: 150, y: 0, w: 100, h: 40 });
    const frame = createNode("frame", { name: "Frame", x: 0, y: 0, w: 100, h: 40, children: [spill] });
    const doc = docWith(frame);
    const clipped = computeLayout(doc);
    expect(clipsContent(frame)).toBe(true);
    expect(hitTest(clipped, doc, 180, 20)).toBeNull();
    frame.clip = false;
    const open = computeLayout(doc);
    expect(clipsContent(frame)).toBe(false);
    expect(hitTest(open, doc, 180, 20)?.node.id).toBe(spill.id);
  });
});

describe("new layout fields in .slate files", () => {
  test("serializes non-default layout values and round trips", () => {
    const doc = createDoc("stack-file");
    doc.guides = [
      { id: "g1", axis: "x", at: 80 },
      { id: "g2", axis: "y", at: 40.5 },
    ];
    const row = createNode("frame", {
      name: "Row",
      w: 300,
      h: 80,
      clip: false,
      stack: { dir: "row", gap: 8, pad: 10, align: "center", justify: "between", padTop: 20, padBottom: 12, wrap: true },
      children: [createNode("rect", { name: "Fill", x: 4, y: 5, w: 100, h: 30, sizing: { x: "fill", y: "hug" }, minW: 60, maxW: 180, minH: 20, maxH: 90 })],
    });
    doc.root.push(row);
    const text = serializeDesign(doc);
    expect(text).toContain("stack row gap 8 pad 10 align center justify between pad-top 20 pad-bottom 12");
    expect(text).toContain("sizing fill hug");
    expect(text).toContain("min-w 60");
    expect(text).toContain("max-w 180");
    expect(text).toContain("min-h 20");
    expect(text).toContain("max-h 90");
    expect(text).toContain("unclip");
    expect(text).toContain("guide x 80");
    expect(text).toContain("guide y 40.5");

    const again = parseDesign(text);
    expect(serializeDesign(again)).toBe(text);
    const parsedRow = again.root[0];
    expect(parsedRow.stack).toEqual(row.stack);
    expect(parsedRow.clip).toBe(false);
    expect(parsedRow.children[0]).toMatchObject({ sizing: { x: "fill", y: "hug" }, minW: 60, maxW: 180, minH: 20, maxH: 90 });
    expect(again.guides?.map((guide) => [guide.axis, guide.at])).toEqual([
      ["x", 80],
      ["y", 40.5],
    ]);
  });

  test("defaults are left out of the file", () => {
    const doc = createDoc("plain");
    doc.root.push(createNode("frame", { name: "Frame", stack: { dir: "column", gap: 12, pad: 16 } }));
    const text = serializeDesign(doc);
    expect(text).not.toContain("align");
    expect(text).not.toContain("justify");
    expect(text).not.toContain("sizing");
    expect(text).not.toContain("clip");
    expect(text).not.toContain("unclip");
    expect(textOfNode(doc.root[0])).toBe("");
  });
});
