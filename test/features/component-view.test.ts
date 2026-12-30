import { describe, expect, test } from "bun:test";
import { countOverrides, createComponent, detachCopy, dissolveComponent, insertCopy, resetCopy } from "../../src/canvas/editing/component-actions.ts";
import { instancesOf, mastersOf } from "../../src/core/components/instances.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { findNode } from "../../src/core/design/tree.ts";

function setup() {
  const doc = createDoc("Shop");
  const button = createNode("frame", {
    name: "Button",
    x: 20,
    y: 20,
    w: 100,
    h: 40,
    fill: "#112233",
    children: [createNode("text", { name: "Label", text: "OK", w: 80, h: 20 })],
  });
  const home = createNode("frame", { name: "Home", w: 400, h: 600, children: [button] });
  const cart = createNode("frame", { name: "Cart", x: 500, w: 400, h: 600 });
  doc.root.push(home, cart);
  const editor = new Editor(doc);
  editor.select([button.id]);
  expect(createComponent(editor)).toBeNull();
  return { editor, button: button.id, home: home.id, cart: cart.id };
}

describe("component actions", () => {
  test("a copy lands in the frame under the point and follows the main version", () => {
    const { editor, cart, button } = setup();
    const id = insertCopy(editor, "Button", { x: 700, y: 300 })!;
    expect(findNode(findNode(editor.doc.root, cart)!.children, id)).toMatchObject({ x: 150, y: 280, instance: "Button" });
    editor.update((doc) => void (findNode(doc.root, button)!.fill = "#ff0000"));
    expect(findNode(editor.doc.root, id)!.fill).toBe("#ff0000");
  });

  test("a component cannot get a copy of itself inside", () => {
    const { editor, button } = setup();
    const id = insertCopy(editor, "Button", { x: 70, y: 40 })!;
    expect(findNode(findNode(editor.doc.root, button)!.children, id)).toBeNull();
  });

  test("differences are counted and can be reset", () => {
    const { editor } = setup();
    const id = insertCopy(editor, "Button", { x: 700, y: 300 })!;
    const copy = () => findNode(editor.doc.root, id)!;
    editor.update(() => void (copy().children[0].text = "Buy"));
    expect(countOverrides(editor, copy())).toBe(1);
    resetCopy(editor, id);
    expect(copy().children[0].text).toBe("OK");
  });

  test("a detached copy and a dissolved component go their own way", () => {
    const { editor, button } = setup();
    const first = insertCopy(editor, "Button", { x: 700, y: 100 })!;
    insertCopy(editor, "Button", { x: 700, y: 300 });
    detachCopy(editor, first);
    expect(instancesOf(editor.doc, "Button")).toHaveLength(1);
    dissolveComponent(editor, "Button");
    expect(mastersOf(editor.doc).size).toBe(0);
    editor.update((doc) => void (findNode(doc.root, button)!.fill = "#00ff00"));
    expect(findNode(editor.doc.root, first)!.fill).toBe("#112233");
  });
});
