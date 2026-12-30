import { describe, expect, test } from "bun:test";
import { compareDesigns } from "../../src/core/editing/compare.ts";
import { summaryOf } from "../../src/features/versions/comparison-words.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";
import { findNode } from "../../src/core/design/tree.ts";
import { applyLayerChange, placeBeside, takeScreen } from "../../src/core/editing/take-changes.ts";

const PICTURE = "data:image/png;base64,AAAA";

function shop(): DesignDoc {
  const doc = createDoc("Shop");
  doc.tokens = { ink: "#111111" };
  doc.root.push(
    createNode("frame", {
      name: "Home",
      w: 300,
      h: 500,
      children: [
        createNode("text", { name: "Title", text: "Shop", w: 100, h: 20 }),
        createNode("frame", { name: "Bar", y: 60, w: 300, h: 50, children: [createNode("rect", { name: "Button", w: 80, h: 30, fill: "@ink" })] }),
      ],
    }),
    createNode("frame", { name: "Cart", x: 400, w: 300, h: 500 }),
  );
  return doc;
}

/** Ids are not stored in files, so another version always has other ids. */
const reread = (doc: DesignDoc): DesignDoc => parseDesign(serializeDesign(doc));

describe("comparing designs", () => {
  test("two readings of one file are the same", () => {
    const comparison = compareDesigns(shop(), reread(shop()));
    expect(comparison.screens.map((screen) => screen.kind)).toEqual(["same", "same"]);
    expect(summaryOf(comparison)).toBe("No differences");
  });

  test("a changed layer is named with its path and what changed", () => {
    const after = reread(shop());
    after.root[0].children[1].children[0].w = 120;
    after.root[0].children[0].text = "Store";
    const [home] = compareDesigns(shop(), after).screens;
    expect(home.kind).toBe("changed");
    expect(home.layers.map((layer) => layer.path).sort()).toEqual(["Bar / Button", "Title"]);
    expect(home.layers.find((layer) => layer.path === "Title")!.details.join()).toContain('"Shop" → "Store"');
  });

  test("a moved screen is no change of the screen", () => {
    const after = reread(shop());
    after.root[1].x = 900;
    expect(compareDesigns(shop(), after).screens.every((screen) => screen.kind === "same")).toBe(true);
  });

  test("added and removed screens and changed tokens are listed", () => {
    const after = reread(shop());
    after.root.splice(1, 1, createNode("frame", { name: "Checkout", w: 300, h: 500 }));
    after.tokens.ink = "#222222";
    const comparison = compareDesigns(shop(), after);
    expect(comparison.screens.map((screen) => [screen.name, screen.kind]).sort()).toEqual([
      ["Cart", "removed"],
      ["Checkout", "added"],
      ["Home", expect.any(String)],
    ]);
    expect(comparison.tokens).toEqual([{ name: "ink", before: "#111111", after: "#222222" }]);
    expect(summaryOf(comparison)).toContain("1 color token");
  });
});

describe("taking a screen over", () => {
  test("it keeps ids and place, and brings its colors and pictures", () => {
    const doc = shop();
    const from = reread(shop());
    from.tokens.brand = "#ff0000";
    from.images = { "logo.png": PICTURE };
    from.root[0].children[0].textColor = "@brand";
    from.root[0].children.push(createNode("rect", { name: "Logo", image: "logo.png" }));
    from.root[0].x = 5000;
    const [current] = doc.root;
    const title = current.children[0].id;
    const taken = takeScreen(doc, current, from, from.root[0]);
    expect(taken).toMatchObject({ id: current.id, x: 0 });
    expect(taken.children[0].id).toBe(title);
    expect(doc.root).toHaveLength(2);
    expect(doc.tokens.brand).toBe("#ff0000");
    expect(doc.images).toEqual({ "logo.png": PICTURE });
  });

  test("another picture of the same name gets a name of its own", () => {
    const doc = shop();
    doc.images = { "logo.png": "data:image/png;base64,BBBB" };
    const from = createDoc("Other");
    from.images = { "logo.png": PICTURE };
    from.root.push(createNode("frame", { name: "About", children: [createNode("rect", { image: "logo.png" })] }));
    const taken = takeScreen(doc, null, from, from.root[0]);
    placeBeside(doc, [taken]);
    expect(doc.images["logo.png"]).toBe("data:image/png;base64,BBBB");
    expect(doc.images[taken.children[0].image!]).toBe(PICTURE);
    expect(taken.x).toBeGreaterThanOrEqual(700);
  });
});

describe("taking a layer over", () => {
  test("a changed layer is replaced in place and keeps its id", () => {
    const doc = shop();
    const other = reread(shop());
    other.tokens.brand = "#00aa00";
    other.root[0].children[0].text = "Store";
    other.root[0].children[0].textColor = "@brand";
    const [home] = compareDesigns(doc, other).screens;
    const title = home.layers.find((layer) => layer.path === "Title")!;
    const id = doc.root[0].children[0].id;
    expect(applyLayerChange(doc, doc.root[0], title, other, "after")).toBe(true);
    expect(doc.root[0].children[0]).toMatchObject({ id, text: "Store", textColor: "@brand" });
    expect(doc.tokens.brand).toBe("#00aa00");
  });

  test("a layer added on the other side is inserted, and can be removed again", () => {
    const doc = shop();
    const other = reread(shop());
    other.root[0].children.push(createNode("rect", { name: "Badge", w: 20, h: 20 }));
    const [home] = compareDesigns(doc, other).screens;
    const added = home.layers.find((layer) => layer.path === "Badge")!;
    expect(applyLayerChange(doc, doc.root[0], added, other, "after")).toBe(true);
    const badge = doc.root[0].children.find((child) => child.name === "Badge")!;
    expect(badge).toBeDefined();
    // Taking the older side back removes it from the newer document.
    const older = shop();
    const reverse = compareDesigns(older, other).screens[0].layers.find((layer) => layer.path === "Badge")!;
    expect(applyLayerChange(other, other.root[0], reverse, older, "before")).toBe(true);
    expect(other.root[0].children.some((child) => child.name === "Badge")).toBe(false);
  });

  test("a layer removed on the other side can be restored or removed", () => {
    const doc = shop();
    const other = reread(shop());
    other.root[0].children = other.root[0].children.filter((child) => child.name !== "Title");
    const [home] = compareDesigns(doc, other).screens;
    const removed = home.layers.find((layer) => layer.path === "Title")!;
    expect(applyLayerChange(doc, doc.root[0], removed, other, "after")).toBe(true);
    expect(doc.root[0].children.some((child) => child.name === "Title")).toBe(false);
    // The older document still has it, so the reverse side restores it.
    const back = reread(shop());
    const reverse = compareDesigns(back, doc).screens[0].layers.find((layer) => layer.path === "Title")!;
    expect(applyLayerChange(doc, doc.root[0], reverse, back, "before")).toBe(true);
    expect(doc.root[0].children.some((child) => child.name === "Title")).toBe(true);
  });

  test("a changed nested layer inside a renamed parent is found by id", () => {
    const doc = shop();
    doc.root[0].children[1].name = "Header";
    const other = reread(doc);
    other.root[0].children[1].children[0].fill = "#ff00ff";
    const [home] = compareDesigns(doc, other).screens;
    const change = home.layers.find((layer) => layer.path === "Header / Button")!;
    const id = doc.root[0].children[1].children[0].id;
    expect(applyLayerChange(doc, doc.root[0], change, other, "after")).toBe(true);
    expect(findNode(doc.root, id)?.fill).toBe("#ff00ff");
  });

  test("taking a screen-level layer keeps the screen root", () => {
    const doc = shop();
    const other = reread(shop());
    other.root[0].fill = "#123456";
    other.root[0].children.push(createNode("text", { name: "Extra", text: "Extra" }));
    const [home] = compareDesigns(doc, other).screens;
    const rootChange = home.layers.find((layer) => layer.path === "Home" && layer.before && layer.after)!;
    const id = doc.root[0].id;
    expect(applyLayerChange(doc, doc.root[0], rootChange, other, "after")).toBe(true);
    expect(doc.root[0]).toMatchObject({ id, fill: "#123456" });
    expect(doc.root[0].children.some((child) => child.name === "Extra")).toBe(true);
  });
});
