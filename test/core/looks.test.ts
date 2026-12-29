import { describe, expect, test } from "bun:test";
import { renderMockImage } from "../../src/exchange/export-image.ts";
import { dressNode, isLook, LOOKS } from "../../src/core/looks.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/model.ts";

const doc = createDoc();
const label = createNode("text", { text: "Save", align: "center", textColor: "#FF0000", w: 100, h: 20 });
const button = (fill: string): DesignNode => createNode("frame", { name: "Save button", w: 100, h: 40, fill, radius: 12, border: { color: "#00FF00", width: 3 }, children: [label] });

describe("looks", () => {
  test("as designed changes nothing", () => {
    const node = button("#123456");
    expect(dressNode(doc, node, false, "design").node).toBe(node);
  });

  test("a library restyles the button and what is in it, not the design", () => {
    const node = button("#123456");
    const dressed = dressNode(doc, node, false, "mui");
    expect(dressed.node).toMatchObject({ fill: "#1976D2", radius: 4, border: null });
    expect(dressed.shadow).not.toHaveLength(0);
    expect(dressNode(doc, label, false, "mui", dressed.inherited)).toMatchObject({ uppercase: true, node: { textColor: "#FFFFFF", fontWeight: 500 } });
    expect(node).toMatchObject({ fill: "#123456", radius: 12 });
    expect(label.textColor).toBe("#FF0000");
  });

  test("light buttons are drawn outlined", () => {
    expect(dressNode(doc, button("#FFFFFF"), false, "mui").node).toMatchObject({ fill: "none", border: { width: 1 } });
  });

  test("Tabris keeps the colors of the app", () => {
    const dressed = dressNode(doc, button("#646464"), false, "tabris");
    expect(dressed.node).toMatchObject({ fill: "#646464", radius: 4 });
    expect(dressNode(doc, label, false, "tabris", dressed.inherited).node.textColor).toBe("#FF0000");
    const screen = createNode("frame", { fill: "#ABCDEF", radius: 20 });
    expect(dressNode(doc, screen, true, "tabris").node).toBe(screen);
  });

  test("a checkbox with its label is no box, the mark in it is", () => {
    const mark = createNode("rect", { name: "Box", w: 20, h: 20, fill: "#039BE5" });
    const row = createNode("frame", { name: "Notify me", component: "checkbox", w: 200, h: 32, children: [mark] });
    expect(dressNode(doc, row, false, "mui").node).toBe(row);
    expect(dressNode(doc, mark, false, "mui").node).toMatchObject({ fill: "#1976D2", radius: 2 });
    expect(dressNode(doc, { ...mark, fill: "#FFFFFF" }, false, "mui").node.fill).toBe("#FFFFFF");
  });

  test("exported pictures show the look", () => {
    const design = createDoc();
    const screen = createNode("frame", { name: "Home", w: 200, h: 100, children: [button("#123456")] });
    design.root.push(screen);
    const plain = renderMockImage(design, [{ frameId: screen.id }]).svg;
    const mui = renderMockImage(design, [{ frameId: screen.id }], { look: "mui" }).svg;
    expect(plain).toContain("#123456");
    expect(plain).not.toContain("<filter");
    expect(mui).toContain('fill="#1976D2"');
    expect(mui).toContain(">SAVE<");
    expect(mui).toContain("<feDropShadow");
  });

  test("knows its own ids", () => {
    expect(LOOKS.every(({ id }) => isLook(id))).toBe(true);
    expect(isLook("bootstrap")).toBe(false);
  });
});
