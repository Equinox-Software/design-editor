import { describe, expect, test } from "bun:test";
import { createNode } from "../../src/core/design/model.ts";
import { applyNodePatch } from "../../src/core/editing/node-patch.ts";

describe("editing new node fields through patches", () => {
  test("applies sizing, constraints, clip, typography and runs", () => {
    const node = createNode("text", { name: "Label", text: "Hi" });
    const result = applyNodePatch(node, {
      sizing: "fill hug",
      minW: 80,
      maxW: 300,
      minH: 20,
      maxH: 100,
      clip: true,
      fontFamily: "Georgia",
      lineHeight: 1.6,
      letterSpacing: 1.5,
      runs: [{ text: "Hi", bold: true, color: "#FF0000" }],
    });
    expect(node.sizing).toEqual({ x: "fill", y: "hug" });
    expect([node.minW, node.maxW, node.minH, node.maxH]).toEqual([80, 300, 20, 100]);
    expect(node.clip).toBe(true);
    expect(node).toMatchObject({ fontFamily: "Georgia", lineHeight: 1.6, letterSpacing: 1.5 });
    expect(node.runs).toEqual([{ text: "Hi", bold: true, color: "#FF0000" }]);
    expect(result.changed).toContain("runs");
  });

  test("a link keeps its conditions and other outcomes", () => {
    const node = createNode("rect", { name: "Sign in" });
    const link = { screen: "Home", when: "the password is right", or: [{ screen: "Login", state: "error", when: "it is wrong" }] };
    applyNodePatch(node, { link });
    expect(node.link).toEqual(link);
    applyNodePatch(node, { link: { screen: "Home", state: null } });
    expect(node.link).toEqual({ screen: "Home" });
    expect(() => applyNodePatch(node, { link: { screen: "Home", or: [{ state: "error" }] } })).toThrow(/link.screen/);
  });

  test("applies image fit, focus, crop, component properties and slots", () => {
    const node = createNode("frame", { name: "Master" });
    applyNodePatch(node, {
      imageFit: "cover",
      imageFocus: { x: 0.2, y: 0.9 },
      imageCrop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
      properties: [{ name: "label", type: "text", part: "Label", default: "OK", options: ["a", "b"] }],
      props: { label: "Go", shown: false },
      slot: "content",
    });
    expect(node).toMatchObject({
      imageFit: "cover",
      imageFocus: { x: 0.2, y: 0.9 },
      imageCrop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
      props: { label: "Go", shown: false },
      slot: "content",
    });
    expect(node.properties?.[0]).toMatchObject({ name: "label", type: "text", part: "Label", default: "OK", options: ["a", "b"] });
  });

  test("clears optional fields with null and rejects invalid values", () => {
    const node = createNode("frame", {
      name: "Reset",
      sizing: { x: "fill" },
      minW: 10,
      clip: false,
      fontFamily: "Georgia",
      lineHeight: 2,
      letterSpacing: 1,
      imageFit: "cover",
      imageFocus: { x: 0.2, y: 0.2 },
      imageCrop: { x: 0, y: 0, w: 0.5, h: 0.5 },
      slot: "content",
      props: { a: 1 },
    });
    applyNodePatch(node, {
      sizing: null,
      minW: null,
      clip: null,
      fontFamily: null,
      lineHeight: null,
      letterSpacing: null,
      imageFit: "contain",
      imageFocus: null,
      imageCrop: null,
      slot: null,
      props: {},
      runs: [],
      properties: null,
    });
    for (const key of [
      "sizing",
      "minW",
      "clip",
      "fontFamily",
      "lineHeight",
      "letterSpacing",
      "imageFit",
      "imageFocus",
      "imageCrop",
      "slot",
      "props",
      "runs",
      "properties",
    ] as const) {
      expect(node[key]).toBeUndefined();
    }
    expect(() => applyNodePatch(node, { imageCrop: { x: 0.8, y: 0, w: 0.5, h: 0.5 } })).toThrow();
    expect(() => applyNodePatch(node, { sizing: "huge" })).toThrow();
    expect(() => applyNodePatch(node, { lineHeight: 0 })).toThrow();
  });
});
