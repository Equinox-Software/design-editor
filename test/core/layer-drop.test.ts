import { describe, expect, test } from "bun:test";
import { canDrag, layerDropAt, type ListedLayer } from "../../src/core/editing/layer-drop.ts";
import { createInstance } from "../../src/core/components/instances.ts";
import { moveInto } from "../../src/core/editing/structure.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { findNode } from "../../src/core/design/tree.ts";

// Listed from the top: Home > [Title, Card > [Price, Name], Back]
function setup() {
  const doc = createDoc("Shop");
  const child = (name: string): DesignNode => createNode("text", { name });
  const card = createNode("frame", { name: "Card", x: 10, y: 100, w: 200, h: 80, children: [child("Name"), child("Price")] });
  const home = createNode("frame", { name: "Home", w: 300, h: 500, children: [child("Back"), card, child("Title")] });
  doc.root.push(home);
  const rows: ListedLayer[] = [];
  const list = (nodes: DesignNode[], depth: number): void => {
    for (const node of [...nodes].reverse()) {
      rows.push({ id: node.id, depth, isOpen: node.children.length > 0 });
      list(node.children, depth + 1);
    }
  };
  list(doc.root, 0);
  const id = (name: string): string => rows.map((row) => findNode(doc.root, row.id)!).find((node) => node.name === name)!.id;
  const drop = (moving: string, over: string, at: number, depth = 9) => {
    const place = layerDropAt(
      doc,
      rows,
      rows.findIndex((row) => row.id === id(over)),
      at,
      depth,
      [id(moving)],
    );
    if (place) moveInto(doc, [id(moving)], { parentId: place.parentId, index: place.index });
    return place;
  };
  const shown = (node: DesignNode): string[] => [...node.children].reverse().map((entry) => entry.name);
  return { doc, home, card, id, drop, shown };
}

describe("dropping layers in the list", () => {
  test("above and below a row reorder as listed", () => {
    const { home, drop, shown } = setup();
    expect(shown(home)).toEqual(["Title", "Card", "Back"]);
    drop("Back", "Title", 0.1);
    expect(shown(home)).toEqual(["Back", "Title", "Card"]);
    drop("Title", "Back", 0.1);
    expect(shown(home)).toEqual(["Title", "Back", "Card"]);
  });

  test("the middle of a frame puts the layer on top of its children", () => {
    const { card, drop, shown } = setup();
    expect(drop("Title", "Card", 0.5)?.side).toBe("inside");
    expect(shown(card)).toEqual(["Title", "Price", "Name"]);
  });

  test("below the last child, pointing left leaves the frame", () => {
    const inside = setup();
    inside.drop("Title", "Name", 0.9, 2);
    expect(inside.shown(inside.card)).toEqual(["Price", "Name", "Title"]);
    const outside = setup();
    outside.drop("Title", "Name", 0.9, 1);
    expect(outside.shown(outside.home)).toEqual(["Card", "Title", "Back"]);
  });

  test("a frame cannot go into itself or its children", () => {
    const { drop } = setup();
    expect(drop("Card", "Price", 0.2)).toBeNull();
  });

  test("parts of a copy stay where the main version has them, the copy itself moves", () => {
    const { doc, home, card } = setup();
    card.master = "Card";
    const copy = createInstance(card, { x: 10, y: 300 });
    home.children.push(copy);
    expect(canDrag(doc, copy.id)).toBe(true);
    expect(canDrag(doc, copy.children[0].id)).toBe(false);
  });
});
