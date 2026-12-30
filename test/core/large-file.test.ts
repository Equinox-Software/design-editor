import { describe, expect, test } from "bun:test";
import { designSize, isLargeDesign, LARGE_DESIGN_LAYERS, largestScreenLayers, largeDesignSummary } from "../../src/core/design/large-file.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";

describe("large design measurement", () => {
  test("counts layers, screens and tokens and compares with a threshold", () => {
    const doc = createDoc("Big");
    doc.tokens.a = "#111111";
    doc.tokens.b = "#222222";
    const first = createNode("frame", { name: "One", children: [createNode("rect"), createNode("text")] });
    const second = createNode("frame", { name: "Two" });
    doc.root.push(first, second);
    expect(designSize(doc)).toEqual({ layers: 4, screens: 2, tokens: 2 });
    expect(isLargeDesign(doc, 4)).toBe(true);
    expect(isLargeDesign(doc, 5)).toBe(false);
    expect(isLargeDesign(doc, LARGE_DESIGN_LAYERS)).toBe(false);
    expect(largestScreenLayers(doc)).toBe(3);
    expect(largeDesignSummary(doc)).toBe("4 layers across 2 screens");
  });
});
