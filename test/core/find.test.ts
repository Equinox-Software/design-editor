import { describe, expect, test } from "bun:test";
import { colorToToken, findMatches, freeTokenName, replaceMatches, replaceObstacle } from "../../src/core/editing/find.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";

function setup(): DesignDoc {
  const doc = createDoc("Shop");
  doc.tokens = { ink: "#112233" };
  doc.root.push(
    createNode("frame", {
      name: "Home",
      fill: "#FFFFFF",
      children: [
        createNode("text", { name: "Title", text: "Cart and cartoon", textColor: "@ink", fontSize: 20 }),
        createNode("text", { name: "Note", text: "Price: $1 (cart)", textColor: "#4F6BF0", fontSize: 12 }),
        createNode("rect", { name: "Box", fill: "#4f6bf0" }),
      ],
    }),
  );
  return doc;
}

describe("find and replace", () => {
  test("text is found in any case, or by whole words and case", () => {
    const doc = setup();
    expect(findMatches(doc, { kind: "text", find: "cart" })).toHaveLength(2);
    expect(replaceMatches(doc, { kind: "text", find: "cart", wholeWord: true }, "Basket")).toBe(2);
    expect(doc.root[0].children.map((node) => node.text).slice(0, 2)).toEqual(["Basket and cartoon", "Price: $1 (Basket)"]);
    expect(findMatches(setup(), { kind: "text", find: "cart", matchCase: true, wholeWord: true })).toHaveLength(1);
  });

  test("special characters are ordinary text on both sides", () => {
    const doc = setup();
    expect(replaceMatches(doc, { kind: "text", find: "$1 (" }, "$& [")).toBe(1);
    expect(doc.root[0].children[1].text).toBe("Price: $& [cart)");
  });

  test("a color matches however it is written, and only one place can be replaced", () => {
    const doc = setup();
    const matches = findMatches(doc, { kind: "color", find: "#4F6bf0" });
    expect(matches).toHaveLength(2);
    expect(
      replaceMatches(
        doc,
        { kind: "color", find: "#4f6bf0" },
        "@ink",
        matches.find((match) => match.field === "fill"),
      ),
    ).toBe(1);
    expect(doc.root[0].children[2].fill).toBe("@ink");
    expect(doc.root[0].children[1].textColor.toLowerCase()).toBe("#4f6bf0");
  });

  test("a color becomes a token used in every place", () => {
    const doc = setup();
    expect(colorToToken(doc, "#4f6bf0", "ink")).toEqual({ name: "ink-2", count: 2 });
    expect(doc.tokens["ink-2"].toLowerCase()).toBe("#4f6bf0");
    expect(doc.root[0].children[2].fill).toBe("@ink-2");
    expect(freeTokenName(doc, "@my color")).toBe("my-color");
  });

  test("the search can be limited to the selection", () => {
    const doc = setup();
    expect(findMatches(doc, { kind: "color", find: "#4f6bf0", within: [doc.root[0].children[2].id] })).toHaveLength(1);
  });

  test("values that make no sense are refused", () => {
    expect(replaceObstacle("color", "blueish")).not.toBeNull();
    expect(replaceObstacle("color", "@ink")).toBeNull();
    expect(replaceObstacle("fontSize", "big")).not.toBeNull();
    expect(replaceObstacle("name", " ")).not.toBeNull();
    expect(replaceObstacle("text", "")).toBeNull();
    expect(replaceMatches(setup(), { kind: "fontSize", find: "12" }, "-1")).toBe(0);
  });
});
