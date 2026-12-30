import { describe, expect, test } from "bun:test";
import { captureIntoDesign } from "../../src/features/live/capture/capture-into-design.ts";
import { screenFromCapture } from "../../src/features/live/capture/captured-screen.ts";
import { loadPictures } from "../../src/features/live/capture/load-pictures.ts";
import { parseShadow, readColor } from "../../src/features/live/page/capture/css-values.ts";
import type { PageCapture } from "../../src/shared/live-protocol.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { findNode } from "../../src/core/design/tree.ts";

const PICTURE = "data:image/png;base64,AAAA";
const page = (): PageCapture => ({
  title: "Orders",
  width: 1000,
  height: 700,
  background: "#FAFAFA",
  isCut: false,
  layers: [
    {
      kind: "box",
      name: "Card",
      x: 10,
      y: 20,
      w: 300,
      h: 100,
      fill: "#FFFFFF",
      radius: 4,
      border: { color: "#CCCCCC", width: 1 },
      children: [{ kind: "text", name: "Total", x: 8, y: 8, w: 60, h: 20, text: "Total", fontSize: 14, fontWeight: 700, color: "#222222", align: "left" }],
    },
    { kind: "image", name: "Logo", x: 400, y: 0, w: 64, h: 64, fill: "#E3E6EC", source: "http://localhost:3000/logo.png" },
  ],
});

describe("capturing a page", () => {
  test("colors of computed styles are read with their opacity", () => {
    expect(readColor("rgb(255, 0, 16)")).toMatchObject({ hex: "#FF0010", alpha: 1 });
    expect(readColor("rgba(0, 0, 0, 0)")?.alpha).toBe(0);
    expect(readColor("nonsense")).toBeNull();
  });

  test("boxes, texts and pictures become layers of a screen", () => {
    const capture = page();
    Object.assign(capture.layers[1], { url: PICTURE });
    const { screen, images } = screenFromCapture(capture, createDoc("Shop"))!;
    expect(screen).toMatchObject({ name: "Orders", w: 1000, h: 700, fill: "#FAFAFA" });
    expect(screen.children[0]).toMatchObject({ type: "frame", name: "Card", radius: 4 });
    expect(screen.children[0].children[0]).toMatchObject({ type: "text", text: "Total", fontWeight: 700 });
    expect(images[screen.children[1].image!]).toBe(PICTURE);
  });

  test("pictures the page could not read are loaded once, a failure keeps the box", async () => {
    const capture = page();
    capture.layers.push({ ...capture.layers[1] }, { ...capture.layers[1], source: "http://localhost:3000/gone.png" });
    const asked: string[] = [];
    await loadPictures(capture, async (address) => {
      asked.push(address);
      if (address.endsWith("gone.png")) throw new Error("gone");
      return PICTURE;
    });
    expect(asked).toHaveLength(2);
    expect(capture.layers.slice(1).map((layer) => layer.url)).toEqual([PICTURE, PICTURE, undefined]);
    expect(capture.layers[3].fill).toBe("#E3E6EC");
  });

  test("data from a page is not trusted", () => {
    expect(screenFromCapture(null, createDoc("Shop"))).toBeNull();
    const capture = page() as unknown as { layers: unknown[] };
    capture.layers.push(
      null,
      5,
      { kind: "image", url: "javascript:alert(1)", x: Number.NaN, w: 1e12, h: "4", name: {} },
      { kind: "text", text: 5, color: "url(x)" },
    );
    const { screen, images } = screenFromCapture(capture, createDoc("Shop"))!;
    expect(images).toEqual({});
    for (const node of screen.children) expect([node.x, node.y, node.w, node.h].every(Number.isFinite)).toBe(true);
  });

  test("box shadows and selectors are captured and survive untrusted data", () => {
    expect(parseShadow("rgba(0, 0, 0, 0.2) 0px 4px 12px 2px")).toEqual({ x: 0, y: 4, blur: 12, spread: 2, color: "#00000033" });
    expect(parseShadow("rgb(10, 20, 30) 1px 2px 3px")).toEqual({ x: 1, y: 2, blur: 3, spread: 0, color: "#0A141E" });
    expect(parseShadow("inset 0 1px 2px #000")).toBeNull();
    expect(parseShadow("none")).toBeNull();
    const capture = page();
    capture.url = "http://localhost:3000/orders";
    capture.layers[0].selector = "#orders > .card";
    capture.layers[0].shadow = { x: 0, y: 4, blur: 12, spread: 0, color: "#00000033" };
    const { screen } = screenFromCapture(capture, createDoc("Shop"))!;
    expect(screen).toMatchObject({ liveUrl: "http://localhost:3000/orders", selector: "body" });
    expect(screen.children[0]).toMatchObject({ selector: "#orders > .card", shadow: { y: 4, blur: 12, color: "#00000033" } });
  });
});

describe("binding repeated captures to layers", () => {
  const capture = (title: string): PageCapture => ({
    title,
    url: "http://localhost:3000/orders",
    width: 400,
    height: 300,
    background: "#FFFFFF",
    isCut: false,
    layers: [
      {
        kind: "box",
        name: "Card",
        selector: "#orders > .card",
        x: 10,
        y: 10,
        w: 200,
        h: 80,
        fill: "#FFFFFF",
        children: [
          {
            kind: "text",
            name: "Title",
            selector: "#orders > .card::text1",
            x: 8,
            y: 8,
            w: 100,
            h: 20,
            text: title,
            fontSize: 14,
            color: "#111111",
            align: "left",
          },
        ],
      },
    ],
  });

  test("a repeated capture updates matching layers, ids and keeps manual layers", () => {
    const doc = createDoc("Shop");
    const first = captureIntoDesign(doc, capture("Orders"))!;
    expect(first.updated).toBe(false);
    expect(doc.root).toHaveLength(1);
    const screen = first.screen;
    const card = screen.children[0];
    const textNode = card.children[0];
    expect(card.selector).toBe("#orders > .card");
    screen.children.push(createNode("text", { name: "My note", text: "manual" }));

    const next = capture("Orders · 2");
    next.layers[0].x = 24;
    next.layers[0].w = 260;
    next.layers[0].shadow = { x: 0, y: 2, blur: 8, spread: 0, color: "#00000022" };
    next.layers[0].children![0].text = "Orders · 2";
    next.layers.push({ kind: "box", name: "Footer", selector: "#orders > footer", x: 0, y: 120, w: 400, h: 30, fill: "#EEEEEE" });
    const second = captureIntoDesign(doc, next)!;
    expect(second.updated).toBe(true);
    expect(doc.root).toHaveLength(1);
    expect(second.screen.id).toBe(screen.id);
    const updatedCard = findNode(doc.root, card.id)!;
    expect(updatedCard).toMatchObject({ x: 24, w: 260, shadow: { y: 2, blur: 8, color: "#00000022" } });
    expect(findNode(doc.root, textNode.id)).toMatchObject({ text: "Orders · 2" });
    expect(doc.root[0].children.some((child) => child.name === "Footer" && child.selector === "#orders > footer")).toBe(true);
    expect(doc.root[0].children.some((child) => child.name === "My note" && !child.selector)).toBe(true);

    // A stale bound layer disappears on the next capture; manual layers stay.
    const third = capture("Orders");
    third.layers = third.layers.slice(0, 1);
    captureIntoDesign(doc, third);
    expect(doc.root[0].children.some((child) => child.name === "Footer")).toBe(false);
    expect(doc.root[0].children.some((child) => child.name === "My note")).toBe(true);
  });

  test("a different URL adds another captured screen", () => {
    const doc = createDoc("Shop");
    captureIntoDesign(doc, capture("Orders"));
    const other = capture("Orders");
    other.url = "http://localhost:3000/archive";
    const result = captureIntoDesign(doc, other)!;
    expect(result.updated).toBe(false);
    expect(doc.root).toHaveLength(2);
  });
});
