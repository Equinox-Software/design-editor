import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createDoc, createNode } from "../../src/core/model.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { renderMockImage } from "../../src/exchange/export-image.ts";

function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  return window.document as unknown as Document;
}
setupDom();
const { renderCanvas } = await import("../../src/canvas/canvas.ts");
const { computeLayout } = await import("../../src/core/layout.ts");

const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";

describe("image placeholder layer", () => {
  test("round trips as an image node with a picture", () => {
    const doc = createDoc("shots");
    doc.images = { "hero.png": PICTURE };
    const node = createNode("image", { name: "Hero", x: 10, y: 20, w: 240, h: 160, image: "hero.png" });
    doc.root.push(node);
    const parsed = parseDesign(serializeDesign(doc));
    expect(parsed.root[0]).toMatchObject({ type: "image", name: "Hero", w: 240, h: 160, image: "hero.png" });
    expect(parsed.images?.["hero.png"]).toBe(PICTURE);
  });

  test("renders a placeholder until a picture is set", () => {
    const doc = createDoc("shots");
    const node = createNode("image", { name: "Image" });
    doc.root.push(node);
    const viewport = document.createElement("div");
    const world = document.createElement("div");
    const overlay = document.createElement("div");
    const layout = computeLayout(doc);
    const options = { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: false };
    renderCanvas({ viewport, world, overlay }, doc, layout, { zoom: 1, panX: 0, panY: 0 }, options);
    expect(world.querySelector(".node-image .image-placeholder")).toBeTruthy();
    doc.images = { shot: PICTURE };
    node.image = "shot";
    renderCanvas({ viewport, world, overlay }, doc, layout, { zoom: 1, panX: 0, panY: 0 }, options);
    expect((world.querySelector(".image-placeholder") as HTMLElement).style.display).toBe("none");
  });

  test("exports a placeholder caption when no picture is set", () => {
    const doc = createDoc("shots");
    const screen = createNode("frame", { name: "Home", w: 240, h: 160, children: [createNode("image", { name: "Image" })] });
    doc.root.push(screen);
    const image = renderMockImage(doc, [{ frameId: screen.id }]);
    expect(image.svg).toContain(">Image</text>");
  });
});
