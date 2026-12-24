import { describe, expect, test } from "bun:test";
import { loadPictures, readColor, screenFromCapture, type PageCapture } from "../src/live-capture.ts";
import { createDoc } from "../src/model.ts";

const PICTURE = "data:image/png;base64,AAAA";
const page = (): PageCapture => ({
  title: "Orders", width: 1000, height: 700, background: "#FAFAFA", isCut: false,
  layers: [
    { kind: "box", name: "Card", x: 10, y: 20, w: 300, h: 100, fill: "#FFFFFF", radius: 4, border: { color: "#CCCCCC", width: 1 }, children: [{ kind: "text", name: "Total", x: 8, y: 8, w: 60, h: 20, text: "Total", fontSize: 14, fontWeight: 700, color: "#222222", align: "left" }] },
    { kind: "image", name: "Logo", x: 400, y: 0, w: 64, h: 64, fill: "#E3E6EC", source: "http://localhost:3000/logo.png" },
  ],
}) as PageCapture;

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
    capture.layers.push(null, 5, { kind: "image", url: "javascript:alert(1)", x: Number.NaN, w: 1e12, h: "4", name: {} }, { kind: "text", text: 5, color: "url(x)" });
    const { screen, images } = screenFromCapture(capture, createDoc("Shop"))!;
    expect(images).toEqual({});
    for (const node of screen.children) expect([node.x, node.y, node.w, node.h].every(Number.isFinite)).toBe(true);
  });
});
