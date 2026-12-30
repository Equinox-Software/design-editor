import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { resolveColor } from "../../src/core/design/tokens.ts";

function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document;
  return window.document;
}
const doc = setupDom();
const { renderCanvas } = await import("../../src/canvas/canvas.ts");

function options(over: Record<string, unknown> = {}) {
  return { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: false, ...over };
}
function refs() {
  const make = (): HTMLElement => doc.createElement("div");
  return { viewport: make(), world: make(), overlay: make() };
}
const view = { zoom: 1, panX: 0, panY: 0 };

describe("canvas cache invalidation", () => {
  /** Draws with a look, and checks that an updated canvas shows the same as a new one. */
  function drawnWithLook(design: DesignDoc, id: string): () => string {
    const kept = refs();
    const draw = (into: ReturnType<typeof refs>): string => {
      renderCanvas(into, design, computeLayout(design), view, options({ look: "mui" }));
      return into.world.querySelector<HTMLElement>(`[data-id="${id}"]`)!.style.cssText;
    };
    return () => {
      const updated = draw(kept);
      expect(updated).toBe(draw(refs()));
      return updated;
    };
  }

  test("a look follows changes of the fill, the token, the name and the component", () => {
    const design = createDoc("looks");
    design.tokens = { dark: "#111111", light: "#ffffff" };
    const root = createNode("frame", { name: "Home", w: 300, h: 200 });
    const button = createNode("frame", { name: "Button", x: 10, y: 10, w: 120, h: 40, fill: "@dark" });
    button.children.push(createNode("text", { name: "Label", text: "Go", align: "center", w: 100, h: 20, x: 10, y: 10 }));
    root.children.push(button);
    design.root.push(root);
    const draw = drawnWithLook(design, button.id);
    const filled = draw();

    button.fill = "@light";
    const outlined = draw();
    expect(outlined).not.toBe(filled);

    button.fill = "@dark";
    expect(draw()).toBe(filled);
    design.tokens.dark = "#fafafa";
    expect(draw()).toBe(outlined);

    button.component = "card";
    const card = draw();
    expect(card).not.toBe(outlined);
    button.component = "none";
    expect(draw()).not.toBe(card);
    delete button.component;
    expect(draw()).toBe(outlined);
  });

  test("a look follows changes of the children and the link", () => {
    const design = createDoc("recognize");
    const root = createNode("frame", { name: "Home", w: 300, h: 200 });
    const box = createNode("frame", { name: "Box", x: 0, y: 0, w: 120, h: 40, fill: "#ffffff" });
    const label = createNode("text", { name: "Label", text: "Go", align: "center", w: 80, h: 20 });
    box.children.push(label);
    root.children.push(box);
    design.root.push(root);
    const draw = drawnWithLook(design, box.id);
    const button = draw();
    label.visible = false;
    const card = draw();
    expect(card).not.toBe(button);
    box.link = { screen: "Next" };
    expect(draw()).toBe(button);
    delete box.link;
    expect(draw()).toBe(card);
  });

  test("shadows, borders and frame clipping repaint their styles", () => {
    const design = createDoc("chrome");
    const frame = createNode("frame", { name: "Frame", w: 200, h: 100, fill: "#ffffff", radius: 10 });
    design.root.push(frame);
    const r = refs();
    const render = () => renderCanvas(r, design, computeLayout(design), view, options());
    render();
    const wrapper = r.world.querySelector<HTMLElement>(`[data-id="${frame.id}"]`)!;
    expect(wrapper.style.boxShadow).toBe("");
    frame.shadow = { x: 2, y: 4, blur: 8, spread: 1, color: "#00000055" };
    render();
    expect(wrapper.style.boxShadow).toContain("2px 4px 8px 1px");
    frame.shadow = undefined;
    frame.border = { color: "#ff0000", width: 2 };
    render();
    expect(wrapper.style.boxShadow).toContain("inset 0 0 0 2px");
    const content = wrapper.querySelector<HTMLElement>(".frame-content")!;
    expect(content.style.overflow).toBe("hidden");
    frame.clip = false;
    render();
    expect(content.style.overflow).toBe("visible");
  });

  test("plain text changes and runs update without stale DOM", () => {
    const design = createDoc("text-cache");
    const label = createNode("text", { name: "Label", text: "One", w: 100, h: 30 });
    design.root.push(label);
    const r = refs();
    const optionsPlain = options();
    renderCanvas(r, design, computeLayout(design), view, optionsPlain);
    expect(r.world.querySelector(`[data-id="${label.id}"]`)?.textContent).toBe("One");
    label.text = "Two";
    renderCanvas(r, design, computeLayout(design), view, optionsPlain);
    expect(r.world.querySelector(`[data-id="${label.id}"]`)?.textContent).toBe("Two");
    label.runs = [
      { text: "A", bold: true },
      { text: "B", color: "#ff0000" },
    ];
    renderCanvas(r, design, computeLayout(design), view, optionsPlain);
    expect(r.world.querySelectorAll(".text-run")).toHaveLength(2);
    expect(r.world.querySelector(`[data-id="${label.id}"]`)?.textContent).toBe("AB");
    label.runs = [{ text: "C" }];
    renderCanvas(r, design, computeLayout(design), view, optionsPlain);
    expect(r.world.querySelectorAll(".text-run")).toHaveLength(1);
    expect(r.world.querySelector(`[data-id="${label.id}"]`)?.textContent).toBe("C");
  });

  test("image placeholder keeps its DOM across unchanged frame renders", () => {
    const design = createDoc("image-cache");
    design.images = { "hero.png": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" };
    const image = createNode("image", { name: "Hero", w: 120, h: 80, image: "hero.png", imageFit: "cover" });
    design.root.push(image);
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const wrapper = r.world.querySelector<HTMLElement>(`[data-id="${image.id}"]`)!;
    expect(wrapper.dataset.hasImage).toBe("true");
    expect(wrapper.querySelector(".image-placeholder")).toBeTruthy();
    image.imageCrop = { x: 0.1, y: 0.2, w: 0.5, h: 0.5 };
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(wrapper.style.backgroundSize).toBe("200% 200%");
    image.imageCrop = undefined;
    image.imageFocus = { x: 0.2, y: 0.8 };
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(wrapper.style.backgroundPosition).toBe("20% 80%");
  });

  test("radius and opacity changes repaint the wrapper", () => {
    const design = createDoc("radius-opacity");
    const box = createNode("rect", { name: "Box", w: 80, h: 60, radius: 6, opacity: 1 });
    design.root.push(box);
    const r = refs();
    const render = () => renderCanvas(r, design, computeLayout(design), view, options());
    render();
    const wrapper = r.world.querySelector<HTMLElement>(`[data-id="${box.id}"]`)!;
    expect(wrapper.style.borderRadius).toBe("6px");
    box.radius = 18;
    box.opacity = 0.5;
    render();
    expect(wrapper.style.borderRadius).toBe("18px");
    expect(wrapper.style.opacity).toBe("0.5");
  });

  test("image changes made while hidden paint correctly once shown", () => {
    const design = createDoc("hidden-image");
    const data = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    design.images = { "a.png": data, "b.png": data };
    const image = createNode("image", { name: "Hero", w: 80, h: 60, image: "a.png" });
    design.root.push(image);
    const r = refs();
    const render = () => renderCanvas(r, design, computeLayout(design), view, options());
    render();
    const wrapper = r.world.querySelector<HTMLElement>(`[data-id="${image.id}"]`)!;
    expect(wrapper.style.backgroundImage).toContain(data);
    image.visible = false;
    render();
    image.image = "b.png";
    render();
    image.image = undefined;
    image.visible = true;
    render();
    expect(wrapper.style.backgroundImage).toBe("");
    expect(wrapper.dataset.hasImage).toBeUndefined();
  });

  test("the turning of a spinner starts and stops with its look", () => {
    const design = createDoc("motion");
    const spinner = createNode("ellipse", { name: "Spinner", component: "spinner", w: 40, h: 40 });
    design.root.push(createNode("frame", { name: "Home", w: 300, h: 200, children: [spinner] }));
    const r = refs();
    const motion = (look: string): string | undefined => {
      renderCanvas(r, design, computeLayout(design), view, options({ look }));
      return r.world.querySelector<HTMLElement>(`[data-id="${spinner.id}"]`)!.dataset.motion;
    };
    expect([motion("design"), motion("mui"), motion("design")]).toEqual([undefined, "spin", undefined]);
  });

  test("layers tagged for the agent are marked without anything being selected", () => {
    const design = createDoc("tags");
    const button = createNode("rect", { name: "Button", w: 120, h: 40 });
    design.root.push(button);
    const r = refs();
    const labels = (tags: string[]): Array<string | null> => {
      renderCanvas(r, design, computeLayout(design), view, options({ tags }));
      return [...r.overlay.querySelectorAll(".tag-box")].map((box) => box.textContent);
    };
    expect(labels([button.id])).toEqual(["@1"]);
    expect(labels([])).toEqual([]);
  });

  test("rich text run colors follow token changes", () => {
    const design = createDoc("runs-token");
    design.tokens = { color: "#112233" };
    const label = createNode("text", { name: "Label", text: "A", w: 100, h: 30, runs: [{ text: "A", color: "@color" }] });
    design.root.push(label);
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(r.world.querySelector<HTMLElement>(".text-run")?.style.color).toBe("#112233");
    design.tokens.color = "#445566";
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(r.world.querySelector<HTMLElement>(".text-run")?.style.color).toBe("#445566");
  });
});

describe("resolveColor fast paths", () => {
  test("resolves literals, single tokens, chains, cycles and missing tokens", () => {
    const design = createDoc("colors");
    design.tokens = { brand: "#112233", alias: "@brand", loopA: "@loopB", loopB: "@loopA" };
    expect(resolveColor(design, "#abcdef")).toBe("#abcdef");
    expect(resolveColor(design, "none")).toBe("none");
    expect(resolveColor(design, "@brand")).toBe("#112233");
    expect(resolveColor(design, "@alias")).toBe("#112233");
    expect(resolveColor(design, "@missing")).toBe("#FF00AA");
    expect(resolveColor(design, "@loopA")).toBe("#FF00AA");
    design.library = { tokens: { lib: "#445566" }, masters: [], images: {}, errors: [], files: [] };
    expect(resolveColor(design, "@lib")).toBe("#445566");
    expect(resolveColor(design, "@brand")).toBe("#112233");
  });
});
