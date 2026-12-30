import { describe, expect, test } from "bun:test";
import { copyLayers, pasteLayers } from "../../src/core/editing/clipboard.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { findNode, walkNodes } from "../../src/core/design/tree.ts";

const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";

describe("clipboard with the new layer fields", () => {
  test("keeps sizing, typography, runs, image settings, props and slots", () => {
    const doc = createDoc("Source");
    doc.tokens = { ink: "#111111", accent: "#3355ff" };
    doc.images = { "photo.png": PICTURE };
    const frame = createNode("frame", {
      name: "Card",
      master: "Card",
      x: 20,
      y: 30,
      w: 200,
      h: 120,
      sizing: { x: "fill", y: "hug" },
      minW: 100,
      maxW: 400,
      minH: 50,
      maxH: 300,
      clip: false,
      slot: "content",
      properties: [
        { name: "tone", type: "color", default: "@accent" },
        { name: "picture", type: "image", default: "photo.png" },
      ],
      props: { tone: "@accent", picture: "photo.png" },
    });
    frame.children.push(
      createNode("text", {
        name: "Label",
        text: "Hello",
        runs: [{ text: "Hello", bold: true, color: "@ink" }],
        fontFamily: "Georgia",
        lineHeight: 1.6,
        letterSpacing: 1.5,
        w: 100,
        h: 30,
      }),
      createNode("image", {
        name: "Shot",
        image: "photo.png",
        imageFit: "cover",
        imageFocus: { x: 0.2, y: 0.8 },
        imageCrop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
      }),
    );
    doc.root.push(frame);

    const text = copyLayers(doc, [frame.id]);
    expect(text).toContain("sizing fill hug");
    expect(text).toContain("min-w 100");
    expect(text).toContain("max-w 400");
    expect(text).toContain("min-h 50");
    expect(text).toContain("max-h 300");
    expect(text).toContain("unclip");
    expect(text).toContain('slot "content"');
    expect(text).toContain('font-family "Georgia"');
    expect(text).toContain("line-height 1.6");
    expect(text).toContain("letter-spacing 1.5");
    expect(text).toContain("runs ");
    expect(text).toContain("image-fit cover");
    expect(text).toContain("image-focus 0.2 0.8");
    expect(text).toContain("image-crop 0.1 0.1 0.5 0.5");
    expect(text).toContain("properties ");
    expect(text).toContain("props ");
    expect(text).toContain("token accent #3355ff");
    expect(text).toContain("token ink #111111");
    expect(text).toContain('image-data "photo.png"');

    const other = createDoc("Other");
    const ids = pasteLayers(other, text, { selection: [], center: { x: 400, y: 300 } });
    expect(ids).toHaveLength(1);
    const pasted = other.root[0];
    expect(pasted).toMatchObject({
      name: "Card",
      master: "Card",
      sizing: { x: "fill", y: "hug" },
      minW: 100,
      maxW: 400,
      minH: 50,
      maxH: 300,
      clip: false,
      slot: "content",
    });
    expect(pasted.properties).toEqual(frame.properties);
    expect(pasted.props).toEqual(frame.props);
    expect(pasted.children[0]).toMatchObject({
      fontFamily: "Georgia",
      lineHeight: 1.6,
      letterSpacing: 1.5,
      runs: [{ text: "Hello", bold: true, color: "@ink" }],
    });
    expect(pasted.children[1]).toMatchObject({ imageFit: "cover", imageFocus: { x: 0.2, y: 0.8 }, imageCrop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
    expect(other.tokens).toEqual({ ink: "#111111", accent: "#3355ff" });
    expect(other.images).toEqual({ "photo.png": PICTURE });
  });

  test("pasted layers get fresh ids and stay inside the source frame when selected", () => {
    const doc = createDoc("Board");
    const frame = createNode("frame", { name: "Frame", x: 100, y: 100, w: 300, h: 200 });
    const card = createNode("frame", { name: "Card", w: 120, h: 80, children: [createNode("text", { name: "Title", text: "Hi" })] });
    frame.children.push(card);
    doc.root.push(frame);
    const text = copyLayers(doc, [card.id]);
    const ids = pasteLayers(doc, text, { selection: [frame.id], center: { x: 0, y: 0 } });
    expect(ids).toHaveLength(1);
    const pasted = findNode(doc.root, ids[0])!;
    expect(pasted.id).not.toBe(card.id);
    expect(pasted.children[0].id).not.toBe(card.children[0].id);
    const ids2 = new Set<string>();
    walkNodes(doc.root, (node) => ids2.add(node.id));
    let count = 0;
    walkNodes(doc.root, () => void (count += 1));
    expect(ids2.size).toBe(count);
    expect(frame.children.map((child) => child.id)).toContain(pasted.id);
  });

  test("plain text pastes as a text layer and empty clipboard is ignored", () => {
    const doc = createDoc("Paste");
    expect(pasteLayers(doc, "   ", { selection: [], center: { x: 0, y: 0 } })).toEqual([]);
    const ids = pasteLayers(doc, "Hello\nWorld", { selection: [], center: { x: 250, y: 180 } });
    expect(ids).toHaveLength(1);
    const node = doc.root[0];
    expect(node).toMatchObject({ type: "text", name: "Hello", text: "Hello\nWorld" });
    expect(node.w).toBe(280);
    expect(node.h).toBeGreaterThan(30);
    expect(node.x).toBe(250 - 140);
  });

  test("a selected layer is copied beside itself, not centered on the cursor", () => {
    const doc = createDoc("Beside");
    const rect = createNode("rect", { name: "Box", x: 40, y: 50, w: 80, h: 60 });
    doc.root.push(rect);
    const text = copyLayers(doc, [rect.id]);
    const ids = pasteLayers(doc, text, { selection: [rect.id], center: { x: 1000, y: 1000 } });
    const pasted = doc.root.find((node) => node.id === ids[0])!;
    expect([pasted.x, pasted.y]).toEqual([56, 66]);
  });
});
