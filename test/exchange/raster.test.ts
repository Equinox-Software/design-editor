import { describe, expect, test } from "bun:test";
import { inflateSync } from "node:zlib";
import { parseCssColor } from "../../src/exchange/raster/raster-color.ts";
import { renderMockPng, renderScreenPng } from "../../src/exchange/raster/raster.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { base64Png } from "../../src/exchange/raster/png.ts";

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
const isPng = (bytes: Uint8Array): boolean => [...bytes.subarray(0, 8)].join(",") === "137,80,78,71,13,10,26,10";
/** The rows of a picture, each after the byte that names its filter. */
function readPixels(bytes: Uint8Array): Uint8Array {
  const start = Buffer.from(bytes).indexOf("IDAT");
  return inflateSync(bytes.subarray(start + 4, start + 4 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(start - 4)));
}
const samePng = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, index) => byte === b[index]);

function screenDoc() {
  const doc = createDoc("raster");
  const screen = createNode("frame", { name: "Home", w: 120, h: 80, fill: "#FFFFFF", radius: 0 });
  screen.children.push(createNode("rect", { name: "Box", x: 10, y: 10, w: 40, h: 20, fill: "#FF0000", radius: 0 }));
  doc.root.push(screen);
  return { doc, screen };
}

describe("CSS color parsing for the rasterizer", () => {
  test("reads hex, rgb/rgba and named colors", () => {
    expect(parseCssColor("#f00")).toEqual([255, 0, 0, 255]);
    expect(parseCssColor("#ff008080")).toEqual([255, 0, 128, 128]);
    expect(parseCssColor("rgb(12, 34, 56)")).toEqual([12, 34, 56, 255]);
    expect(parseCssColor("rgba(12, 34, 56, 0.5)")).toEqual([12, 34, 56, 128]);
    expect(parseCssColor("rgb(100% 0% 50%)")).toEqual([255, 0, 128, 255]);
    expect(parseCssColor("red")).toEqual([239, 68, 68, 255]);
    expect(parseCssColor("none")).toEqual([0, 0, 0, 0]);
    expect(parseCssColor("transparent")).toEqual([0, 0, 0, 0]);
  });

  test("falls back to ink for unknown values", () => {
    expect(parseCssColor("not-a-color")).toEqual([26, 28, 34, 255]);
    expect(parseCssColor("")).toEqual([26, 28, 34, 255]);
  });
});

describe("raster PNG rendering", () => {
  test("renders a screen at its own size and scale", () => {
    const { doc, screen } = screenDoc();
    const one = renderScreenPng(doc, { screen: "Home" });
    expect(isPng(one.png)).toBe(true);
    expect(one.frameCount).toBe(1);
    expect(pngSize(one.png)).toEqual({ width: 120, height: 80 });
    const two = renderScreenPng(doc, { screen: "Home", scale: 2 });
    expect(pngSize(two.png)).toEqual({ width: 240, height: 160 });
    expect(two.png.byteLength).toBeGreaterThan(one.png.byteLength);
    expect(one.width).toBe(120);
    expect(one.height).toBe(80);
    void screen;
  });

  test("draws multiple frames side by side with optional titles", () => {
    const doc = createDoc("states");
    const a = createNode("frame", { name: "Login", w: 100, h: 60, fill: "#FFFFFF", screen: { id: "Login", state: "default" } });
    const b = createNode("frame", { name: "Login error", w: 100, h: 60, fill: "#FFEEEE", screen: { id: "Login", state: "error" } });
    doc.root.push(a, b);
    const titled = renderMockPng(
      doc,
      [
        { frameId: a.id, title: "default" },
        { frameId: b.id, title: "error" },
      ],
      { padding: 10, gap: 20 },
    );
    expect(titled.frameCount).toBe(2);
    expect(titled.width).toBe(10 + 100 + 20 + 100 + 10);
    const plain = renderMockPng(doc, [{ frameId: a.id }, { frameId: b.id }], { padding: 10, gap: 20 });
    expect(plain.height).toBe(10 + 60 + 10);
    expect(titled.height).toBeGreaterThan(plain.height + 5);
    expect(samePng(titled.png, plain.png)).toBe(false);
  });

  test("hidden layers change nothing", () => {
    const a = screenDoc();
    const b = screenDoc();
    b.screen.children.push(createNode("rect", { name: "Hidden", x: 60, y: 20, w: 30, h: 30, fill: "#00FF00", visible: false }));
    const one = renderScreenPng(a.doc, { screen: "Home" });
    const two = renderScreenPng(b.doc, { screen: "Home" });
    expect(samePng(one.png, two.png)).toBe(true);
  });

  test("a visible layer changes the pixels", () => {
    const a = screenDoc();
    const b = screenDoc();
    b.screen.children.push(createNode("rect", { name: "Dot", x: 60, y: 20, w: 30, h: 30, fill: "#00FF00", radius: 0 }));
    const one = renderScreenPng(a.doc, { screen: "Home" });
    const two = renderScreenPng(b.doc, { screen: "Home" });
    expect(samePng(one.png, two.png)).toBe(false);
  });

  test("frame clipping follows the clip toggle", () => {
    const make = (clip: boolean) => {
      const doc = createDoc("clip");
      const outer = createNode("frame", { name: "Outer", w: 200, h: 100, fill: "#FFFFFF", radius: 0 });
      const inner = createNode("frame", {
        name: "Inner",
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        fill: "none",
        radius: 0,
        clip,
        children: [createNode("rect", { name: "Spill", x: 80, y: 20, w: 60, h: 40, fill: "#FF0000", radius: 0 })],
      });
      outer.children.push(inner);
      doc.root.push(outer);
      return doc;
    };
    const clipped = renderScreenPng(make(true), { screen: "Outer" });
    const open = renderScreenPng(make(false), { screen: "Outer" });
    expect(samePng(clipped.png, open.png)).toBe(false);
  });

  test("typography changes the rendered text", () => {
    const make = (lineHeight?: number, letterSpacing?: number) => {
      const doc = createDoc("text");
      const screen = createNode("frame", { name: "Home", w: 180, h: 80, fill: "#FFFFFF", radius: 0 });
      screen.children.push(
        createNode("text", {
          name: "Copy",
          text: "Hello world",
          x: 8,
          y: 8,
          w: 160,
          h: 60,
          fontSize: 16,
          ...(lineHeight === undefined ? {} : { lineHeight }),
          ...(letterSpacing === undefined ? {} : { letterSpacing }),
        }),
      );
      doc.root.push(screen);
      return doc;
    };
    const normal = renderScreenPng(make(), { screen: "Home" });
    const tall = renderScreenPng(make(2.2), { screen: "Home" });
    const spaced = renderScreenPng(make(undefined, 4), { screen: "Home" });
    expect(samePng(normal.png, tall.png)).toBe(false);
    expect(samePng(normal.png, spaced.png)).toBe(false);
  });

  test("draws the whole border of an ellipse, wherever it is", () => {
    const drawn = (x: number, y: number): number[] => {
      const { doc, screen } = screenDoc();
      screen.children = [createNode("ellipse", { x, y, w: 20, h: 20, fill: "none", border: { color: "#000000", width: 3 } })];
      const { png, width, height } = renderScreenPng(doc, { screen: "Home" });
      const pixels = readPixels(png);
      return Array.from({ length: height }, (_, row) => pixels.subarray(row * (width * 4 + 1) + 1, (row + 1) * (width * 4 + 1)).filter((_, at) => at % 4 === 0))
        .map((row) => row.filter((red) => red < 128).length)
        .filter((dark) => dark > 0);
    };
    expect(drawn(0, 60)).toEqual(drawn(90, 10));
  });

  test("renders rounded shapes, borders, shadows and ellipses without throwing", () => {
    const doc = createDoc("shapes");
    const screen = createNode("frame", {
      name: "Shapes",
      w: 120,
      h: 120,
      fill: "#FFFFFF",
      radius: 12,
      border: { color: "#000000", width: 2 },
      shadow: { x: 2, y: 4, blur: 6, spread: 0, color: "#00000055" },
    });
    screen.children.push(
      createNode("ellipse", { name: "Circle", x: 10, y: 10, w: 40, h: 40, fill: "#3366FF", border: { color: "#000000", width: 2 } }),
      createNode("rect", { name: "Card", x: 60, y: 60, w: 40, h: 40, fill: "#FFCC00", radius: 8 }),
    );
    doc.root.push(screen);
    const result = renderScreenPng(doc, { screen: "Shapes" });
    expect(isPng(result.png)).toBe(true);
    expect(pngSize(result.png)).toEqual({ width: 120, height: 120 });
  });

  test("base64Png matches standard base64", () => {
    const bytes = Uint8Array.from([0, 1, 2, 250, 255]);
    expect(base64Png(bytes)).toBe(Buffer.from(bytes).toString("base64"));
    expect(base64Png(new Uint8Array())).toBe("");
  });
});
