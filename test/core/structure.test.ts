import { describe, expect, test } from "bun:test";
import { copyLayers, pasteLayers } from "../../src/core/editing/clipboard.ts";
import { pickLayer } from "../../src/canvas/input/pick-layer.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { createDoc, createNode, type DesignDoc, type DesignNode } from "../../src/core/design/model.ts";
import { layerDropAt } from "../../src/core/editing/layer-drop.ts";
import { distributeLayers, dropPlace, groupLayers, moveInto, similarLayers, topMostIds, ungroupLayer } from "../../src/core/editing/structure.ts";
import { cloneNode, findNode } from "../../src/core/design/tree.ts";

function setup() {
  const a = createNode("rect", { name: "A", x: 10, y: 10, w: 20, h: 20, fill: "@accent" });
  const b = createNode("text", { name: "B", text: "B", x: 50, y: 40, w: 30, h: 20 });
  const c = createNode("rect", { name: "C", x: 200, y: 100, w: 20, h: 20 });
  const home = createNode("frame", { name: "Home", x: 100, y: 100, w: 300, h: 300, children: [a, b, c] });
  const list = createNode("frame", {
    name: "List",
    x: 500,
    y: 100,
    w: 200,
    h: 300,
    stack: { dir: "column", gap: 10, pad: 10 },
    children: [createNode("rect", { name: "One", h: 40 }), createNode("rect", { name: "Two", h: 40 })],
  });
  const doc = createDoc();
  doc.tokens = { accent: "@blue", blue: "#0000ff", unused: "#ffffff" };
  doc.root.push(home, list);
  return { doc, a, b, c, home, list };
}

const places = (doc: DesignDoc, nodes: DesignNode[]) => nodes.map((node) => computeLayout(doc).get(node.id)!).map(({ x, y }) => [x, y]);

describe("groups", () => {
  test("keep every layer where it is, both ways", () => {
    const { doc, a, b, c, home } = setup();
    const before = places(doc, [a, b, c]);
    const group = findNode(doc.root, groupLayers(doc, [a.id, b.id])!)!;
    expect(group).toMatchObject({ x: 10, y: 10, w: 70, h: 50 });
    expect(home.children.map((node) => node.name)).toEqual(["Group", "C"]);
    expect(places(doc, [a, b, c])).toEqual(before);
    ungroupLayer(doc, group.id);
    expect(home.children.map((node) => node.name)).toEqual(["A", "B", "C"]);
    expect(places(doc, [a, b, c])).toEqual(before);
  });

  test("need one parent and no screens", () => {
    const { doc, a, home, list } = setup();
    expect(groupLayers(doc, [a.id, list.children[0].id])).toBeNull();
    expect(groupLayers(doc, [home.id, list.id])).toBeNull();
  });
});

test("a selected ancestor covers its descendants", () => {
  const { doc, a, home, list } = setup();
  expect(topMostIds(doc, [a.id, home.id, list.children[0].id])).toEqual([home.id, list.children[0].id]);
});

test("distributes with equal gaps", () => {
  const { doc, a, b, c } = setup();
  distributeLayers(doc, [c.id, a.id, b.id], "x");
  expect([a.x, b.x, c.x]).toEqual([10, 100, 200]);
});

describe("dropping", () => {
  test("moves a layer into the frame under it and keeps its place", () => {
    const { doc, a, home } = setup();
    const inner = createNode("frame", { name: "Inner", x: 0, y: 200, w: 300, h: 100 });
    home.children.push(inner);
    a.y = 220;
    const before = places(doc, [a]);
    const place = dropPlace(doc, computeLayout(doc), [a.id], 115, 325);
    expect(place).toEqual({ parentId: inner.id });
    moveInto(doc, [a.id], place);
    expect(inner.children).toEqual([a]);
    expect(places(doc, [a])).toEqual(before);
  });

  test("onto the canvas makes a root layer", () => {
    const { doc, a } = setup();
    moveInto(doc, [a.id], dropPlace(doc, computeLayout(doc), [a.id], 5, 5));
    expect(doc.root.at(-1)).toBe(a);
    expect(a).toMatchObject({ x: 110, y: 110 });
  });

  test("finds the slot in a stack, also for reordering", () => {
    const { doc, a, list } = setup();
    const [one, two] = list.children;
    const place = dropPlace(doc, computeLayout(doc), [a.id], 550, 155);
    expect(place).toMatchObject({ parentId: list.id, index: 1, line: { y: 155 } });
    moveInto(doc, [a.id], place);
    expect(list.children).toEqual([one, a, two]);
    moveInto(doc, [one.id, a.id], { parentId: list.id, index: 1 });
    expect(list.children).toEqual([two, one, a]);
  });
});

describe("clipboard", () => {
  test("carries layers and only the tokens they use to another design", () => {
    const { doc, a, b } = setup();
    const other = createDoc();
    other.tokens = { accent: "#ff0000" };
    const ids = pasteLayers(other, copyLayers(doc, [a.id, b.id]), { selection: [], center: { x: 500, y: 500 } });
    expect(ids).toHaveLength(2);
    expect(other.tokens).toEqual({ accent: "#ff0000", blue: "#0000ff" });
    const [first, second] = other.root;
    expect([second.x - first.x, second.y - first.y]).toEqual([40, 30]);
    expect([first.x, first.y]).toEqual([465, 475]);
  });

  test("pastes beside its source, and into a selected frame", () => {
    const { doc, a, home, list } = setup();
    const text = copyLayers(doc, [a.id]);
    pasteLayers(doc, text, { selection: [a.id], center: { x: 0, y: 0 } });
    expect(home.children.at(-1)).toMatchObject({ name: "A", x: 26, y: 26 });
    pasteLayers(doc, text, { selection: [list.id], center: { x: 0, y: 0 } });
    expect(list.children.at(-1)!.name).toBe("A");
  });

  test("plain text becomes a text layer, nothing stays nothing", () => {
    const doc = createDoc();
    pasteLayers(doc, "Hello\nworld", { selection: [], center: { x: 0, y: 0 } });
    expect(doc.root[0]).toMatchObject({ type: "text", text: "Hello\nworld", name: "Hello" });
    expect(pasteLayers(doc, "  ", { selection: [], center: { x: 0, y: 0 } })).toEqual([]);
  });
});

test("a copy shares no settings with its source", () => {
  const source = createNode("frame", { stack: { dir: "row", gap: 4, pad: 4 }, border: { color: "#000000", width: 1 } });
  const copy = cloneNode(source);
  copy.stack!.gap = 20;
  copy.border!.width = 3;
  expect(source).toMatchObject({ stack: { gap: 4 }, border: { width: 1 } });
  expect(copy.id).not.toBe(source.id);
});

test("a control is picked as a whole until one of its parts is selected", () => {
  const label = createNode("text", { name: "Label", text: "Save", x: 10, y: 10, w: 80, h: 20 });
  const button = createNode("rect", { name: "Save button", x: 20, y: 20, w: 100, h: 40, children: [label] });
  const heading = createNode("text", { name: "Heading", text: "Hi", x: 20, y: 100, w: 80, h: 20 });
  const doc = createDoc();
  doc.root.push(createNode("frame", { name: "Home", w: 300, h: 300, children: [button, heading] }));
  const editor = new Editor(doc);
  const pick = (node: DesignNode, deep = false) => pickLayer(editor, editor.layout().get(node.id)!, deep)!.node.name;
  expect(pick(heading)).toBe("Heading");
  expect(pick(label)).toBe("Save button");
  editor.select([button.id]);
  expect(pick(label)).toBe("Save button");
  expect(pick(label, true)).toBe("Label");
  editor.select([label.id]);
  expect(pick(label)).toBe("Label");
});

test("a form field is picked as a whole, a group is not", () => {
  const label = createNode("text", { name: "Label", text: "City", w: 80, h: 20 });
  const field = createNode("frame", { name: "City", y: 30, w: 200, h: 48, jsonforms: { type: "Control", scope: "#/properties/city" }, children: [label] });
  const title = createNode("text", { name: "Label", text: "Place", w: 80, h: 20 });
  const group = createNode("frame", { name: "Place", w: 200, h: 100, jsonforms: { type: "Group", label: "Place" }, children: [title, field] });
  const doc = createDoc();
  doc.root.push(createNode("frame", { name: "Home", w: 300, h: 300, children: [group] }));
  const editor = new Editor(doc);
  const pick = (node: DesignNode, deep = false) => pickLayer(editor, editor.layout().get(node.id)!, deep)!.node.id;
  expect(pick(label)).toBe(field.id);
  expect(pick(label, true)).toBe(label.id);
  expect(pick(title)).toBe(title.id);
});

test("a layer dropped on a form field lands beside it", () => {
  const field = (name: string): DesignNode => createNode("frame", { name, w: 200, h: 48, jsonforms: { type: "Control", scope: `#/properties/${name}` } });
  const [city, street] = [field("city"), field("street")];
  const group = createNode("frame", {
    name: "Place",
    w: 200,
    h: 200,
    stack: { dir: "column", gap: 0, pad: 0 },
    jsonforms: { type: "Group" },
    children: [city, street],
  });
  const doc = createDoc();
  doc.root.push(group);
  expect(dropPlace(doc, computeLayout(doc), ["other"], 50, 60)).toMatchObject({ parentId: group.id, index: 1 });
  const rows = [{ id: city.id, depth: 1, isOpen: false }];
  expect(layerDropAt(doc, rows, 0, 0.5, 1, [street.id])?.parentId).toBe(group.id);
});

test("similar layers share kind and look, wherever they are", () => {
  const { doc, a, c, list } = setup();
  const other = createNode("rect", { name: "Other", fill: "@accent", w: 90 });
  list.children.push(other);
  expect(similarLayers(doc, a)).toEqual([a.id, other.id]);
  expect(similarLayers(doc, c)).not.toContain(a.id);
});
