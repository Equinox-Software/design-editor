import { describe, expect, test } from "bun:test";
import { inferActionLabel } from "../../src/core/editing/history.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";

function base(): DesignDoc {
  const doc = createDoc("History");
  const frame = createNode("frame", { name: "Home", w: 200, h: 150, stack: { dir: "column", gap: 8, pad: 10 } });
  frame.children.push(
    createNode("text", { name: "Label", text: "Hello", w: 100, h: 20, fontSize: 16 }),
    createNode("image", { name: "Photo", w: 100, h: 80, image: "hero.png" }),
  );
  doc.root.push(frame);
  return doc;
}

function label(change: (doc: DesignDoc) => void): string {
  const before = base();
  const after = structuredClone(before);
  change(after);
  return inferActionLabel(before, after);
}

describe("history labels for newer features", () => {
  test("labels guides, sizing and clipping changes", () => {
    expect(
      label((doc) => {
        doc.guides = [{ id: "g1", axis: "x", at: 20 }];
      }),
    ).toBe("Edited guides");
    expect(
      label((doc) => {
        doc.guides = [{ id: "g1", axis: "x", at: 20 }];
      }),
    ).toBe("Edited guides");
    expect(
      label((doc) => {
        doc.root[0].children[0].sizing = { x: "fill" };
      }),
    ).toBe("Changed sizing");
    expect(
      label((doc) => {
        doc.root[0].children[0].maxW = 300;
      }),
    ).toBe("Changed sizing");
    expect(
      label((doc) => {
        doc.root[0].clip = false;
      }),
    ).toBe("Changed clipping");
  });

  test("labels typography and rich text edits", () => {
    expect(
      label((doc) => {
        doc.root[0].children[0].fontFamily = "Georgia";
      }),
    ).toBe("Changed text style");
    expect(
      label((doc) => {
        doc.root[0].children[0].lineHeight = 1.5;
      }),
    ).toBe("Changed text style");
    expect(
      label((doc) => {
        doc.root[0].children[0].letterSpacing = 1;
      }),
    ).toBe("Changed text style");
    expect(
      label((doc) => {
        doc.root[0].children[0].runs = [{ text: "Hi", bold: true }];
      }),
    ).toBe("Edited text");
  });

  test("labels image fit, focus and crop edits", () => {
    expect(
      label((doc) => {
        doc.root[0].children[1].imageFit = "cover";
      }),
    ).toBe("Changed picture fit");
    expect(
      label((doc) => {
        doc.root[0].children[1].imageFocus = { x: 0.2, y: 0.8 };
      }),
    ).toBe("Changed picture fit");
    expect(
      label((doc) => {
        doc.root[0].children[1].imageCrop = { x: 0, y: 0, w: 0.5, h: 0.5 };
      }),
    ).toBe("Changed picture fit");
  });

  test("labels component property, value and slot edits", () => {
    expect(
      label((doc) => {
        doc.root[0].properties = [{ name: "label", type: "text" }];
      }),
    ).toBe("Changed component");
    expect(
      label((doc) => {
        doc.root[0].props = { label: "Go" };
      }),
    ).toBe("Changed component");
    expect(
      label((doc) => {
        doc.root[0].children[0].slot = "content";
      }),
    ).toBe("Changed component");
  });
});
