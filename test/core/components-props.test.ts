import { describe, expect, test } from "bun:test";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createInstance, instancesOf, mastersOf, setInstanceProps } from "../../src/core/components/instances.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { cloneNode, findNode } from "../../src/core/design/tree.ts";
import { applyComponentProperties } from "../../src/core/components/component-properties.ts";

function setup() {
  const doc = createDoc("Shop");
  const screen = createNode("frame", { name: "Home", w: 400, h: 600 });
  const master = createNode("frame", { name: "Button", master: "Button", w: 160, h: 48, fill: "#112233" });
  const label = createNode("text", { name: "Label", text: "OK", w: 100, h: 20 });
  const slot = createNode("frame", { name: "Content", slot: "content", w: 40, h: 24 });
  master.children.push(label, slot);
  master.properties = [
    { name: "label", type: "text", part: "Label", default: "OK" },
    { name: "shown", type: "boolean", default: true },
    { name: "tone", type: "color", default: "#112233" },
    { name: "size", type: "size", part: "Label", field: "fontSize", default: "medium", options: ["small", "medium", "large"] },
    { name: "big", type: "size", part: "Label", field: "fontSize", options: ["small", "large"], values: { large: 28 } },
    { name: "picture", type: "image", part: "Shot", field: "image", default: "hero.png" },
  ];
  const picture = createNode("image", { name: "Shot", x: 10, y: 10, w: 20, h: 20 });
  master.children.push(picture);
  screen.children.push(master);
  doc.root.push(screen);
  const editor = new Editor(doc);
  editor.update((d) => {
    for (const y of [120, 220]) d.root[0].children.push(createInstance(mastersOf(d).get("Button")!, { x: 20, y }));
  });
  const getMaster = (): DesignNode => mastersOf(editor.doc).get("Button")!;
  const copies = (): DesignNode[] => instancesOf(editor.doc, "Button");
  return { editor, getMaster, copies, screen };
}

describe("component properties", () => {
  test("defaults apply to copies while the main version stays as drawn", () => {
    const { getMaster, copies } = setup();
    const master = getMaster();
    expect(master.children[0].text).toBe("OK");
    const [copy] = copies();
    expect(copy.children[0].text).toBe("OK");
    expect(copy.children[0].fontSize).toBe(16); // medium preset
    expect(copy.fill).toBe("#112233");
    expect(copy.visible).toBe(true);
    expect(copy.children[2].image).toBe("hero.png"); // root property, no target = root? image part Shot points to picture
  });

  test("copy property values change only that copy and keep explicit layer overrides", () => {
    const { editor, copies } = setup();
    const [first, second] = copies();
    editor.update(() => {
      first.children[0].text = "Explicit"; // own override on the label text
      const master = mastersOf(editor.doc).get("Button")!;
      const target = findNode(editor.doc.root, first.id)!;
      setInstanceProps(master, target, { label: "Send", shown: false, tone: "#FFFFFF", size: "large", big: "large", picture: "other.png" });
    });
    const [own, plain] = copies();
    expect(own.props).toMatchObject({ label: "Send", shown: false, tone: "#FFFFFF", size: "large", big: "large", picture: "other.png" });
    expect(own.visible).toBe(false);
    expect(own.fill).toBe("#FFFFFF");
    expect(own.children[0].text).toBe("Explicit"); // explicit override wins over property
    expect(own.children[0].fontSize).toBe(28); // large value from `big`, applied after `size` in declaration order
    expect(own.children[2].image).toBe("other.png");
    expect(plain.visible).toBe(true);
    expect(plain.fill).toBe("#112233");
    expect(second.instance).toBe("Button");
  });

  test("size variant presets work without explicit value maps", () => {
    const { editor, copies } = setup();
    editor.update(() => {
      const master = mastersOf(editor.doc).get("Button")!;
      const target = findNode(editor.doc.root, copies()[0].id)!;
      setInstanceProps(master, target, { size: "large", big: "small" });
    });
    const [copy] = copies();
    expect(copy.children[0].fontSize).toBe(12); // small preset, big overrides size
    expect(applyComponentProperties(getMasterOf(editor), { size: "small", big: undefined }).children[0].fontSize).toBe(12);
  });

  test("master changes still reach copies that have property values", () => {
    const { editor, getMaster, copies } = setup();
    editor.update(() => {
      const master = getMaster();
      const target = findNode(editor.doc.root, copies()[0].id)!;
      setInstanceProps(master, target, { label: "Send" });
    });
    editor.update(() => {
      const master = getMaster();
      master.children[0].fontWeight = 700;
      master.children[0].text = "Changed"; // copies with a label property keep "Send"
      master.radius = 9;
    });
    const [own, plain] = copies();
    expect(own.children[0].text).toBe("Send");
    expect(own.children[0].fontWeight).toBe(700);
    expect(own.radius).toBe(9);
    expect(plain.children[0].text).toBe("Changed");
  });

  test("properties, values and slots round trip through .slate files", () => {
    const { editor, copies, getMaster } = setup();
    editor.update(() => {
      const master = getMaster();
      const target = findNode(editor.doc.root, copies()[0].id)!;
      setInstanceProps(master, target, { label: "Save", size: "large", shown: false });
    });
    const text = serializeDesign(editor.doc);
    expect(text).toContain("properties [");
    expect(text).toContain('"name":"label"');
    expect(text).toContain('slot "content"');
    expect(text).toContain("props {");
    const again = parseDesign(text);
    expect(serializeDesign(again)).toBe(text);
    const master = mastersOf(again).get("Button")!;
    expect(master.properties?.find((property) => property.name === "label")).toEqual({ name: "label", type: "text", part: "Label", default: "OK" });
    expect(master.children[1].slot).toBe("content");
    const [own, plain] = instancesOf(again, "Button");
    expect(own.props).toMatchObject({ label: "Save", size: "large", shown: false });
    expect(own.children[0].text).toBe("Save");
    expect(own.children[0].fontSize).toBe(24);
    expect(own.visible).toBe(false);
    expect(plain.children[0].text).toBe("OK");
    expect(own.children[1].slot).toBe("content");
  });

  test("copies follow the main version after a parse", () => {
    const { editor, copies } = setup();
    editor.update((doc) => {
      const master = mastersOf(doc).get("Button")!;
      setInstanceProps(master, findNode(doc.root, copies()[0].id)!, { label: "Own" });
    });
    const later = new Editor(parseDesign(serializeDesign(editor.doc)));
    later.update((doc) => {
      const master = mastersOf(doc).get("Button")!;
      master.children[0].fontWeight = 800;
      master.fill = "#000000";
    });
    expect(instancesOf(later.doc, "Button").map((copy) => [copy.children[0].text, copy.children[0].fontWeight, copy.fill])).toEqual([
      ["Own", 800, "#000000"],
      ["OK", 800, "#000000"],
    ]);
  });

  test("duplicating a copy keeps its property values", () => {
    const { editor, copies, screen } = setup();
    editor.update((doc) => {
      const master = mastersOf(doc).get("Button")!;
      setInstanceProps(master, findNode(doc.root, copies()[0].id)!, { label: "Send", tone: "#FF0000" });
    });
    editor.update((doc) => {
      const clone = cloneNode(findNode(doc.root, copies()[0].id)!);
      findNode(doc.root, screen.id)!.children.push(clone);
    });
    const cloned = copies().at(-1)!;
    expect(cloned.props).toMatchObject({ label: "Send", tone: "#FF0000" });
    expect(cloned.children[0].text).toBe("Send");
    expect(cloned.fill).toBe("#FF0000");
  });
});

function getMasterOf(editor: Editor): DesignNode {
  return mastersOf(editor.doc).get("Button")!;
}
