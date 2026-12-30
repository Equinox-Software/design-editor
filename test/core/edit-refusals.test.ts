import { beforeEach, describe, expect, test } from "bun:test";
import { addNode, createComponent, deleteNode, setToken, updateNode } from "../../src/core/editing/edit.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createDoc, createNode, type DesignDoc, type DesignNode } from "../../src/core/design/model.ts";
import { exportI18n } from "../../src/core/texts/message-files.ts";

let doc: DesignDoc;
let home: DesignNode;
let bar: DesignNode;

beforeEach(() => {
  doc = createDoc("Shop");
  bar = createNode("frame", { name: "Bar", w: 300, h: 50, children: [createNode("rect", { name: "Button", w: 80, h: 30 })] });
  home = createNode("frame", { name: "Home", w: 300, h: 500, children: [bar] });
  doc.root.push(home);
});

describe("an edit that cannot be done names the reason and leaves the design as it was", () => {
  const refused: Array<[what: string, edit: () => unknown, reason: string]> = [
    ["a layer in a parent that is not there", () => addNode(doc, { type: "rect", parent: "nowhere" }), "no node with id nowhere"],
    ["a layer without a type", () => addNode(doc, { name: "Box" }), "type is required"],
    ["a layer of an unknown type", () => addNode(doc, { type: "blob" }), "type must be one of frame"],
    ["a frame moved into itself", () => updateNode(doc, home.id, { parent: home.id }), "into itself"],
    ["a frame moved into its own child", () => updateNode(doc, home.id, { parent: bar.id }), "into itself or one of its children"],
    ["a move to a parent that is not there", () => updateNode(doc, bar.id, { parent: "nowhere" }), "no node with id nowhere"],
    ["a change of a layer that is not there", () => updateNode(doc, "nowhere", { name: "x" }), "no node with id nowhere"],
    ["deleting a layer that is not there", () => deleteNode(doc, "nowhere"), "no node with id nowhere"],
    ["a token with a space in its name", () => setToken(doc, "dark ink", "#111111"), "no spaces"],
    ["a token of several lines", () => setToken(doc, "ink", "#111111\nroot"), "single-line"],
    ["a component of nothing", () => createComponent(doc, {}), "pass id"],
    ["texts of a design without any", () => exportI18n(doc), "no texts"],
  ];
  test.each(refused)("%s", (_what, edit, reason) => {
    const before = serializeDesign(doc);
    expect(edit).toThrow(reason);
    expect(serializeDesign(doc)).toBe(before);
  });
});

describe("edits that are done", () => {
  test("a layer moves to another parent and place", () => {
    const { node } = addNode(doc, { type: "text", text: "Hi", parent: home.id, index: 0 });
    expect(home.children.map(({ id }) => id)).toEqual([node.id, bar.id]);
    updateNode(doc, node.id, { parent: bar.id });
    expect(home.children).toEqual([bar]);
    expect(bar.children.at(-1)).toBe(node);
    updateNode(doc, node.id, { parent: null });
    expect(doc.root).toEqual([home, node]);
  });

  test("deleting counts the layers inside", () => {
    expect(deleteNode(doc, home.id).layers).toBe(3);
    expect(doc.root).toEqual([]);
  });

  test("a token is set, changed and removed with or without its @", () => {
    expect(setToken(doc, "@ink", " #111111 ")).toEqual({ name: "ink", value: "#111111", removed: false });
    expect(setToken(doc, "ink", null).removed).toBe(true);
    expect(setToken(doc, "ink", null).removed).toBe(false);
  });

  test("texts are written for both kinds of apps", () => {
    addNode(doc, { type: "text", text: "Buy", parent: bar.id });
    expect(JSON.parse(exportI18n(doc, "react"))).toBeObject();
    expect(exportI18n(doc, "tabris")).toMatch(/=\s*Buy/);
    expect(() => exportI18n(doc, "yaml")).toThrow('unknown i18n format "yaml"');
    expect(() => exportI18n(doc, "json", "fr")).toThrow('no texts in "fr"');
  });
});
