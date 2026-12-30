import { describe, expect, test } from "bun:test";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createInstance, instanceAround, instancesOf } from "../../src/core/components/instances.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { findNode } from "../../src/core/design/tree.ts";

const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";
const parseFail = (source: string, pattern: RegExp): void => {
  expect(() => parseDesign(source)).toThrow(pattern);
};

describe("parsing validation for new fields", () => {
  test("rejects malformed stack, sizing and constraint lines", () => {
    parseFail('frame "A" {\n  stack diagonal gap 8 pad 8\n}\n', /stack expects "row" or "column"/);
    parseFail('frame "A" {\n  stack row gap 8 pad 8 mystery 1\n}\n', /invalid stack property/);
    parseFail('frame "A" {\n  stack row gap 8 pad 8 align middle\n}\n', /invalid stack align/);
    parseFail('frame "A" {\n  stack row gap 8 pad 8 justify space\n}\n', /invalid stack justify/);
    parseFail('frame "A" {\n  stack row gap 8\n}\n', /stack expects gap and pad/);
    parseFail('frame "A" {\n  sizing hug huge\n}\n', /invalid sizing mode/);
    parseFail('frame "A" {\n  sizing\n}\n', /sizing expects/);
    parseFail('frame "A" {\n  min-w nope\n}\n', /invalid number/);
  });

  test("rejects bad typography and run lines", () => {
    parseFail('text "A" {\n  line-height 0\n}\n', /line-height must be positive/);
    parseFail('text "A" {\n  line-height nope\n}\n', /invalid number/);
    parseFail('text "A" {\n  runs not-json\n}\n', /runs expects a JSON array/);
    parseFail('text "A" {\n  runs {"text":"x"}\n}\n', /runs expects a JSON array/);
    parseFail('text "A" {\n  runs [{"bold":true}]\n}\n', /each run needs a text string/);
    parseFail('text "A" {\n  font-family\n}\n', /expected a value after "font-family"/);
  });

  test("rejects bad image fit, focus and crop values", () => {
    parseFail('image "Photo" {\n  image-fit stretch\n}\n', /invalid image fit/);
    parseFail('image "Photo" {\n  image-focus 0.2\n}\n', /image-focus expects x y/);
    parseFail('image "Photo" {\n  image-focus 1.2 0.5\n}\n', /between 0 and 1/);
    parseFail('image "Photo" {\n  image-crop 0.1 0.2 0.5\n}\n', /image-crop expects/);
    parseFail('image "Photo" {\n  image-crop 0.8 0 0.5 0.5\n}\n', /must stay inside the image/);
    parseFail('image "Photo" {\n  image-crop 0 0 0 1\n}\n', /must stay inside the image/);
  });

  test("rejects malformed component properties, props and slots", () => {
    parseFail('frame "A" {\n  properties nope\n}\n', /properties expects a JSON array/);
    parseFail('frame "A" {\n  properties {}\n}\n', /properties expects a JSON array/);
    parseFail('frame "A" {\n  properties [{"type":"text"}]\n}\n', /needs a name/);
    parseFail('frame "A" {\n  properties [{"name":"x","type":"magic"}]\n}\n', /unknown component property type/);
    parseFail('frame "A" {\n  properties [{"name":"x","type":"size","options":"small"}]\n}\n', /options must be a list of strings/);
    parseFail('frame "A" {\n  props [1]\n}\n', /props expects a JSON object/);
    parseFail('frame "A" {\n  props {"x":{"nested":true}}\n}\n', /must be a string, number or boolean/);
    parseFail('frame "A" {\n  slot content\n}\n', /expected a quoted string/);
  });

  test("rejects malformed guides", () => {
    parseFail("guide z 20\n", /guide expects x\|y/);
    parseFail("guide x\n", /guide expects x\|y/);
    parseFail("guide x nope\n", /invalid number/);
  });

  test("empty lists and none values clear optional fields", () => {
    const doc = parseDesign(
      [
        'name "Clean"',
        "guide x 10",
        'frame "A" 0 0 10 10 {',
        "  clip",
        "  unclip",
        "  sizing fill hug",
        "  sizing fixed fixed",
        "  min-w -5",
        "  runs []",
        "  properties []",
        "  props {}",
        "  image-fit cover",
        "  image-fit contain",
        "  image-focus 0.2 0.8",
        "  image-focus 0.5 0.5",
        "  image-crop 0.1 0.1 0.5 0.5",
        "  image-crop none",
        '  font-family "Georgia"',
        "  font-family none",
        "}",
        "",
      ].join("\n"),
    );
    const frame = doc.root[0];
    expect(frame.clip).toBe(false);
    expect(frame.sizing).toBeUndefined();
    expect(frame.minW).toBe(0);
    expect(frame.runs).toBeUndefined();
    expect(frame.properties).toBeUndefined();
    expect(frame.props).toBeUndefined();
    expect(frame.imageFit).toBeUndefined();
    expect(frame.imageFocus).toBeUndefined();
    expect(frame.imageCrop).toBeUndefined();
    expect(frame.fontFamily).toBeUndefined();
    expect(doc.guides).toHaveLength(1);
  });

  test("runs keep the flattened text fast path and honor style attributes", () => {
    const doc = parseDesign(
      'text "Label" {\n  runs [{"text":"Hello ","bold":true,"color":"#ff0000"},{"text":"world","link":"Home","fontFamily":"Georgia"}]\n}\n',
    );
    const label = doc.root[0];
    expect(label.text).toBe("Hello world");
    expect(label.runs).toEqual([
      { text: "Hello ", bold: true, color: "#ff0000" },
      { text: "world", link: "Home", fontFamily: "Georgia" },
    ]);
    expect(serializeDesign(doc)).toContain('runs [{"bold":true,"color":"#ff0000","text":"Hello "}');
  });
});

describe("round-tripping new overrides and image references", () => {
  function masterWithCopy() {
    const doc = createDoc("Copy fields");
    const master = createNode("frame", { name: "Button", master: "Button", w: 140, h: 60 });
    const label = createNode("text", { name: "Label", text: "OK", w: 80, h: 20 });
    const box = createNode("rect", { name: "Box", w: 100, h: 40 });
    master.children.push(label, box);
    doc.root.push(master);
    const copy = createInstance(master, { x: 200, y: 20 });
    doc.root.push(copy);
    return { doc, master, copy };
  }

  test("copy overrides for sizing, typography, runs, clip and images survive a round trip", () => {
    const { doc, copy } = masterWithCopy();
    const [label, box] = copy.children;
    box.sizing = { x: "fill", y: "hug" };
    box.minW = 40;
    box.maxW = 120;
    box.minH = 20;
    box.maxH = 90;
    box.clip = false;
    label.fontFamily = "Georgia";
    label.lineHeight = 1.7;
    label.letterSpacing = 0.5;
    label.runs = [{ text: "Go", bold: true, color: "#00aa00" }];
    label.imageFit = "cover";
    label.imageFocus = { x: 0.2, y: 0.8 };
    label.imageCrop = { x: 0.1, y: 0.1, w: 0.5, h: 0.6 };
    const text = serializeDesign(doc);
    expect(text).toContain('set "Box" sizing fill hug');
    expect(text).toContain('set "Box" min-w 40');
    expect(text).toContain('set "Box" max-w 120');
    expect(text).toContain('set "Box" min-h 20');
    expect(text).toContain('set "Box" max-h 90');
    expect(text).toContain('set "Box" unclip');
    expect(text).toContain('set "Label" font-family "Georgia"');
    expect(text).toContain('set "Label" line-height 1.7');
    expect(text).toContain('set "Label" letter-spacing 0.5');
    expect(text).toContain('set "Label" runs ');
    expect(text).toContain('set "Label" image-fit cover');
    expect(text).toContain('set "Label" image-focus 0.2 0.8');
    expect(text).toContain('set "Label" image-crop 0.1 0.1 0.5 0.6');

    const parsed = parseDesign(text);
    expect(serializeDesign(parsed)).toBe(text);
    const parsedCopy = instancesOf(parsed, "Button")[0];
    expect(parsedCopy.children[0]).toMatchObject({
      fontFamily: "Georgia",
      lineHeight: 1.7,
      letterSpacing: 0.5,
      runs: [{ text: "Go", bold: true, color: "#00aa00" }],
      imageFit: "cover",
      imageFocus: { x: 0.2, y: 0.8 },
      imageCrop: { x: 0.1, y: 0.1, w: 0.5, h: 0.6 },
    });
    expect(parsedCopy.children[1]).toMatchObject({
      sizing: { x: "fill", y: "hug" },
      minW: 40,
      maxW: 120,
      minH: 20,
      maxH: 90,
      clip: false,
    });
    expect(instanceAround(parsed, parsedCopy.id)).toBe(parsedCopy);
    expect(findNode(parsed.root, parsedCopy.id)?.instance).toBe("Button");
  });

  test("image data is kept for images used by layers, properties and prop values", () => {
    const doc = createDoc("Images");
    const OTHER = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    doc.images = { "layer.png": PICTURE, "prop.png": PICTURE, "value.png": PICTURE, "unused.png": OTHER };
    const layer = createNode("image", { name: "Layer", image: "layer.png" });
    const master = createNode("frame", { name: "Card", master: "Card", properties: [{ name: "picture", type: "image", default: "prop.png" }] });
    const copy = createNode("frame", { name: "Card 2", instance: "Card", props: { picture: "value.png" } });
    doc.root.push(layer, master, copy);
    const text = serializeDesign(doc);
    expect(text).toContain('image-data "layer.png"');
    expect(text).toContain('image-data "prop.png"');
    expect(text).toContain('image-data "value.png"');
    expect(text).not.toContain("unused.png");
    const parsed = parseDesign(text);
    expect(parsed.images).toEqual({ "layer.png": PICTURE, "prop.png": PICTURE, "value.png": PICTURE });
  });

  test("defaults of new fields are not written to files", () => {
    const doc = createDoc("Defaults");
    const frame = createNode("frame", { name: "Frame" });
    const label = createNode("text", {
      name: "Label",
      text: "Label",
      imageFit: "contain",
      imageFocus: { x: 0.5, y: 0.5 },
      lineHeight: 1.3,
      letterSpacing: 0,
      sizing: { x: "fixed", y: "fixed" },
    });
    frame.clip = true;
    doc.root.push(frame, label);
    const text = serializeDesign(doc);
    for (const marker of ["image-fit", "image-focus", "line-height", "letter-spacing", "clip", "sizing"]) {
      expect(text).not.toContain(marker);
    }
  });
});
