import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { embedImage, isImageDataUrl } from "../../src/core/image-embed.ts";
import { createDoc, createNode } from "../../src/core/model.ts";
import { computeLayout } from "../../src/core/layout.ts";
import { renderMockImage } from "../../src/exchange/export-image.ts";

function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  (globalThis as unknown as { window: unknown }).window = window;
  return window.document as unknown as Document;
}
const doc = setupDom();
const { renderCanvas } = await import("../../src/canvas/canvas.ts");

const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";
const OTHER = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("embedded images", () => {
  test("reuses identical bytes and gives different files unique names", () => {
    const design = createDoc("pictures");
    expect(embedImage(design, "hero.png", PICTURE)).toBe("hero.png");
    expect(embedImage(design, "other-name.png", PICTURE)).toBe("hero.png");
    expect(embedImage(design, "hero.png", OTHER)).toBe("2-hero.png");
    expect(design.images?.["hero.png"]).toBe(PICTURE);
    expect(design.images?.["2-hero.png"]).toBe(OTHER);
    expect(isImageDataUrl(PICTURE)).toBe(true);
    expect(isImageDataUrl("https://example.com/a.png")).toBe(false);
    expect(() => embedImage(design, "notes.txt", "data:text/plain;base64,aGk=")).toThrow();
  });

  test("fit, focus and crop round trip and serialize only non-defaults", () => {
    const design = createDoc("pictures");
    const image = createNode("image", { name: "Hero", image: "hero.png", imageFit: "contain", imageFocus: { x: 0.5, y: 0.5 } });
    design.images = { "hero.png": PICTURE };
    design.root.push(image);
    const plain = serializeDesign(design);
    expect(plain).not.toContain("image-fit");
    expect(plain).not.toContain("image-focus");
    expect(plain).not.toContain("image-crop");

    image.imageFit = "cover";
    image.imageFocus = { x: 0.2, y: 0.8 };
    image.imageCrop = { x: 0.1, y: 0.2, w: 0.5, h: 0.6 };
    const text = serializeDesign(design);
    expect(text).toContain("image-fit cover");
    expect(text).toContain("image-focus 0.2 0.8");
    expect(text).toContain("image-crop 0.1 0.2 0.5 0.6");
    const again = parseDesign(text);
    expect(serializeDesign(again)).toBe(text);
    expect(again.root[0]).toMatchObject({ imageFit: "cover", imageFocus: { x: 0.2, y: 0.8 }, imageCrop: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 } });
  });
});

describe("image rendering", () => {
  test("canvas applies fit, focus and crop and updates when they change", () => {
    const design = createDoc("canvas-image");
    design.images = { "hero.png": PICTURE };
    const image = createNode("image", { name: "Hero", x: 0, y: 0, w: 200, h: 100, image: "hero.png", imageFit: "cover", imageFocus: { x: 0.2, y: 0.8 } });
    design.root.push(image);
    const refs = () => ({ viewport: doc.createElement("div"), world: doc.createElement("div"), overlay: doc.createElement("div") });
    const options = { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: false };
    const r = refs();
    renderCanvas(r, design, computeLayout(design), { zoom: 1, panX: 0, panY: 0 }, options);
    let wrapper = r.world.querySelector<HTMLElement>(`[data-id="${image.id}"]`)!;
    expect(wrapper.style.backgroundSize).toBe("cover");
    expect(wrapper.style.backgroundPosition).toBe("20% 80%");

    image.imageFit = "fill";
    image.imageCrop = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
    const r2 = refs();
    renderCanvas(r2, design, computeLayout(design), { zoom: 1, panX: 0, panY: 0 }, options);
    wrapper = r2.world.querySelector<HTMLElement>(`[data-id="${image.id}"]`)!;
    expect(wrapper.style.backgroundSize).toBe("200% 200%");
    expect(wrapper.style.backgroundPosition).toBe("50% 50%");
  });

  test("export honours fit, focal point and crop rectangle", () => {
    const design = createDoc("export-image");
    design.images = { "hero.png": PICTURE };
    const cover = createNode("image", { name: "Cover", x: 0, y: 0, w: 200, h: 100, image: "hero.png", imageFit: "cover", imageFocus: { x: 1, y: 1 } });
    const cropped = createNode("image", { name: "Cropped", x: 0, y: 120, w: 200, h: 100, image: "hero.png", imageCrop: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 } });
    const screen = createNode("frame", { name: "Home", w: 240, h: 240, children: [cover, cropped] });
    design.root.push(screen);
    const image = renderMockImage(design, [{ frameId: screen.id }]);
    expect(image.svg).toContain('preserveAspectRatio="xMaxYMax slice"');
    expect(image.svg).toContain('width="400" height="200"');
    expect(image.svg).toContain('clip-path="url(#clip-');
    expect(image.svg).toContain('x="-100" y="70" width="400" height="200"');
  });
});
