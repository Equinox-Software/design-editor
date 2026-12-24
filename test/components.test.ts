import { expect, test } from "bun:test";
import { componentOf, emphasisOf } from "../src/components.ts";
import { createDoc, createNode, type DesignNode } from "../src/model.ts";

const box = (name: string, h: number, partial: Partial<DesignNode> = {}): DesignNode => createNode("frame", { name, w: 272, h, ...partial });

test("recognizes components by name, size and content", () => {
  const label = createNode("text", { align: "center" });
  expect(componentOf(box("Home", 480), true)).toBe("screen");
  expect(componentOf(box("Sign in button", 44), false)).toBe("button");
  expect(componentOf(box("Checkout", 44, { link: { screen: "Pay" } }), false)).toBe("button");
  expect(componentOf(box("Go", 40, { children: [label] }), false)).toBe("button");
  expect(componentOf(box("Search bar", 40, { link: { screen: "Search" } }), false)).toBe("input");
  expect(componentOf(box("Chip Natur", 28, { children: [label] }), false)).toBe("chip");
  expect(componentOf(box("Product card", 140), false)).toBe("card");
  expect(componentOf(createNode("rect", { name: "Box", w: 18, h: 18 }), false)).toBe("checkbox");
  expect(componentOf(createNode("rect", { name: "Divider", h: 1 }), false)).toBe("divider");
});

test("leaves pictures, text and invisible layout boxes alone", () => {
  expect(componentOf(createNode("rect", { name: "Cover", h: 180 }), false)).toBeNull();
  expect(componentOf(createNode("text"), false)).toBeNull();
  expect(componentOf(box("Row", 200, { fill: "none" }), false)).toBeNull();
});

test("strong fills are emphasized, also through tokens", () => {
  const doc = createDoc();
  doc.tokens.accent = "#4F6BF0";
  expect(emphasisOf(doc, box("Button", 40, { fill: "@accent" }))).toBe("filled");
  expect(emphasisOf(doc, box("Button", 40, { fill: "#FFFFFF" }))).toBe("outlined");
  expect(emphasisOf(doc, box("Button", 40, { fill: "none" }))).toBe("outlined");
});
