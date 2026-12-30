import { describe, expect, test } from "bun:test";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { copyLayers, pasteLayers } from "../../src/core/editing/clipboard.ts";
import { createInstance, freeComponentName, instancesOf, mastersOf, resetInstance, unlinkInstance } from "../../src/core/components/instances.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { cloneNode, findNode, insertNode, removeNode, walkNodes } from "../../src/core/design/tree.ts";

function setup() {
  const doc = createDoc("Shop");
  const screen = createNode("frame", { name: "Home", w: 400, h: 600 });
  const button = createNode("frame", { name: "Button", x: 20, y: 20, w: 120, h: 40, fill: "#112233", master: "Button" });
  button.children.push(createNode("text", { name: "Label", text: "OK", x: 10, y: 10, w: 100, h: 20 }), createNode("icon", { name: "Icon", x: 90, y: 8 }));
  screen.children.push(button);
  doc.root.push(screen);
  const editor = new Editor(doc);
  editor.update((d) => {
    for (const y of [100, 200]) insertNode(d, createInstance(findNode(d.root, button.id)!, { x: 20, y }), screen.id);
  });
  const master = (): DesignNode => mastersOf(editor.doc).get("Button")!;
  const copies = (): DesignNode[] => instancesOf(editor.doc, "Button");
  return { editor, master, copies, screen };
}

describe("copies follow their main version", () => {
  test("a changed color, text and size reach every copy, their places stay", () => {
    const { editor, master, copies } = setup();
    editor.update(() => {
      master().fill = "#445566";
      master().children[0].text = "Send";
      master().h = 48;
    });
    expect(copies().map((node) => [node.fill, node.children[0].text, node.h, node.y])).toEqual([
      ["#445566", "Send", 48, 100],
      ["#445566", "Send", 48, 200],
    ]);
  });

  test("what a copy set itself stays when the main version changes", () => {
    const { editor, master, copies } = setup();
    editor.update(() => {
      copies()[0].children[0].text = "Cancel";
      copies()[0].fill = "#FFFFFF";
    });
    editor.update(() => {
      master().children[0].text = "Go";
      master().children[0].fontSize = 20;
      master().fill = "#000000";
    });
    const [own, plain] = copies();
    expect([own.children[0].text, own.children[0].fontSize, own.fill]).toEqual(["Cancel", 20, "#FFFFFF"]);
    expect([plain.children[0].text, plain.children[0].fontSize, plain.fill]).toEqual(["Go", 20, "#000000"]);
  });

  test("added and removed layers follow, and layer ids of copies stay", () => {
    const { editor, master, copies } = setup();
    const id = copies()[0].children[0].id;
    editor.update(() => {
      master().children.push(createNode("rect", { name: "Badge" }));
      master().children.splice(1, 1);
    });
    expect(copies()[0].children.map((child) => child.name)).toEqual(["Label", "Badge"]);
    expect(copies()[0].children[0].id).toBe(id);
    const ids = new Set<string>();
    let count = 0;
    walkNodes(editor.doc.root, (node) => {
      ids.add(node.id);
      count += 1;
    });
    expect(ids.size).toBe(count);
  });

  test("moving a layer inside a copy is taken back and reported once", () => {
    const { editor, copies } = setup();
    const reports: number[] = [];
    editor.onRestored = (count) => reports.push(count);
    editor.update(() => {
      copies()[0].children[0].x = 77;
    });
    expect(copies()[0].children[0].x).toBe(10);
    expect(reports).toEqual([1]);
    const steps = editor.canUndo();
    editor.update(() => {
      copies()[0].x = 44;
    });
    expect(reports).toEqual([1]);
    expect(steps).toBe(true);
  });

  test("a copy resized on its own keeps its size and lays out its layers for it", () => {
    const { editor, master, copies } = setup();
    editor.update(() => {
      master().children[0].resize = { x: "stretch" };
    });
    editor.update(() => {
      copies()[0].w = 220;
    });
    expect([copies()[0].w, copies()[0].children[0].w]).toEqual([220, 200]);
    editor.update(() => {
      master().w = 140;
      master().children[0].w = 120;
    });
    expect([copies()[0].w, copies()[0].children[0].w, copies()[1].w]).toEqual([220, 200, 140]);
  });

  test("renaming the component takes the copies along, deleting it sets them free", () => {
    const { editor, master, copies, screen } = setup();
    editor.update(() => {
      master().master = "Action";
    });
    expect(instancesOf(editor.doc, "Action")).toHaveLength(2);
    editor.update((doc) => {
      removeNode(doc, mastersOf(doc).get("Action")!.id);
    });
    expect(copies()).toHaveLength(0);
    expect(findNode(editor.doc.root, screen.id)!.children.map((node) => node.children[0].text)).toEqual(["OK", "OK"]);
    editor.undo();
    expect(instancesOf(editor.doc, "Action")).toHaveLength(2);
  });

  test("a duplicate of the main version becomes a copy", () => {
    const { editor, master, copies, screen } = setup();
    editor.update((doc) => insertNode(doc, cloneNode(master()), screen.id, 0));
    expect(copies()).toHaveLength(3);
    editor.update(() => {
      master().children[0].text = "Yes";
    });
    expect(copies().map((node) => node.children[0].text)).toEqual(["Yes", "Yes", "Yes"]);
  });

  test("components inside components follow through every level", () => {
    const { editor, master, copies } = setup();
    editor.update((doc) => {
      const card = createNode("frame", { name: "Card", x: 0, y: 700, w: 300, h: 200, master: "Card" });
      card.children.push(createInstance(master(), { x: 5, y: 5 }));
      doc.root.push(card);
      insertNode(doc, createInstance(card, { x: 0, y: 1000 }), null);
    });
    editor.update(() => {
      master().children[0].text = "Deep";
    });
    const card = instancesOf(editor.doc, "Card")[0];
    expect(card.children[0].children[0].text).toBe("Deep");
    expect(card.children[0].instance).toBeUndefined();
    expect(copies()).toHaveLength(3);
  });

  test("a component placed inside itself is set free instead of growing forever", () => {
    const { editor, master } = setup();
    editor.update(() => {
      master().children.push(createInstance(master(), { x: 0, y: 0 }));
    });
    expect(master().children[2].instance).toBeUndefined();
  });

  test("reset takes a copy's own changes back, unlink keeps them", () => {
    const { editor, copies } = setup();
    editor.update(() => {
      copies()[0].children[0].text = "Own";
      copies()[1].children[0].text = "Kept";
    });
    editor.update((doc) => {
      resetInstance(doc, copies()[0]);
      unlinkInstance(copies()[1]);
    });
    expect(copies().map((node) => node.children[0].text)).toEqual(["OK"]);
  });

  test("a free name is found for a second component", () => {
    const { editor } = setup();
    expect(freeComponentName(editor.doc, "Button")).toBe("Button 2");
    expect(freeComponentName(editor.doc, " ")).toBe("Component");
  });
});

describe("components in .slate files", () => {
  test("copies are written as their differences and come back the same", () => {
    const { editor, copies } = setup();
    editor.update(() => {
      copies()[0].children[0].text = 'Say "hi"';
      copies()[0].children[1].visible = false;
      copies()[0].border = { color: "#FF0000", width: 2 };
      copies()[1].w = 200;
    });
    const text = serializeDesign(editor.doc);
    expect(text).toContain('set "Label" text "Say \\"hi\\""');
    expect(text.match(/text "Label"/g)).toHaveLength(1);
    const again = parseDesign(text);
    expect(serializeDesign(again)).toBe(text);
    const [first, second] = instancesOf(again, "Button");
    expect([first.children[0].text, first.children[1].visible, first.border?.width, first.x, first.y]).toEqual(['Say "hi"', false, 2, 20, 100]);
    expect(second.w).toBe(200);
    expect(second.children).toHaveLength(2);
  });

  test("a copy keeps following after a round trip", () => {
    const { editor, copies } = setup();
    editor.update(() => {
      copies()[0].children[0].text = "Own";
    });
    const later = new Editor(parseDesign(serializeDesign(editor.doc)));
    later.update((doc) => {
      const master = mastersOf(doc).get("Button")!;
      master.children[0].text = "New";
      master.children[0].fontWeight = 700;
    });
    expect(instancesOf(later.doc, "Button").map((node) => [node.children[0].text, node.children[0].fontWeight])).toEqual([
      ["Own", 700],
      ["New", 700],
    ]);
  });

  test("two layers of one name are told apart", () => {
    const { editor, master, copies } = setup();
    editor.update(() => {
      master().children.push(createNode("text", { name: "Label", text: "Second" }));
    });
    editor.update(() => {
      copies()[0].children[2].text = "Changed";
    });
    const again = parseDesign(serializeDesign(editor.doc));
    expect(instancesOf(again, "Button")[0].children.map((child) => child.text)).toEqual(["OK", "", "Changed"]);
  });

  test("a copied copy pastes with its layers into another design and links up in its own", () => {
    const { editor, copies } = setup();
    editor.update(() => {
      copies()[0].children[0].text = "Own";
    });
    const text = copyLayers(editor.doc, [copies()[0].id]);
    const other = createDoc("Other");
    const [id] = pasteLayers(other, text, { selection: [], center: { x: 0, y: 0 } });
    expect(findNode(other.root, id)!.children[0].text).toBe("Own");
    editor.update((doc) => {
      pasteLayers(doc, text, { selection: [], center: { x: 0, y: 0 } });
    });
    editor.update(() => {
      mastersOf(editor.doc).get("Button")!.children[1].x = 50;
    });
    expect(copies().map((node) => node.children[1].x)).toEqual([50, 50, 50]);
    expect(copies()[2].children[0].text).toBe("Own");
  });
});
