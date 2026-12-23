import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { fitView, renderCanvas, screenToWorld, worldToScreen, type CanvasRefs, type RenderOptions } from "../src/canvas.ts";
import { createDoc, createNode, type DesignDoc } from "../src/model.ts";
import { computeLayout } from "../src/layout.ts";

// canvas.ts builds real elements - give it a DOM without a browser.
function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  return window.document as unknown as Document;
}

const doc = setupDom();

function refs(): CanvasRefs {
  const make = (): HTMLElement => doc.createElement("div");
  return { viewport: make(), world: make(), overlay: make() };
}

function options(over: Partial<RenderOptions> = {}): RenderOptions {
  return {
    selection: [],
    hoverId: null,
    marquee: null,
    editingId: null,
    comments: [],
    showComments: true,
    ...over,
  };
}

function sample(): DesignDoc {
  const design = createDoc("canvas");
  design.tokens = { ink: "#112233", accent: "#ff0000" };
  const label = createNode("text", { name: "Label", text: "Hello", x: 10, y: 10, w: 80, h: 20, fontSize: 16, textColor: "@ink" });
  const frame = createNode("frame", { name: "Card", x: 100, y: 50, w: 200, h: 120, fill: "@accent", children: [label] });
  design.root.push(frame, createNode("rect", { name: "Dot", x: 400, y: 0, w: 30, h: 30, fill: "@accent" }));
  return design;
}

const view = { zoom: 1, panX: 48, panY: 48 };

describe("world/screen conversion", () => {
  test("round trips under zoom and pan", () => {
    const zoomed = { zoom: 2, panX: -30, panY: 75 };
    const screen = worldToScreen(zoomed, 12, 34);
    expect(screen).toEqual({ x: -6, y: 143 });
    expect(screenToWorld(zoomed, screen.x, screen.y)).toEqual({ x: 12, y: 34 });
  });
});

describe("renderCanvas", () => {
  test("draws nodes with resolved colors and nested frame content", () => {
    const design = sample();
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());

    expect(r.world.querySelectorAll(".node")).toHaveLength(3);

    const label = r.world.querySelector(`[data-id="${design.root[0].children[0].id}"]`) as HTMLElement;
    expect(label.textContent).toBe("Hello");
    expect(label.style.fontSize).toBe("16px");
    expect(label.style.color).toBe("#112233"); // @ink resolved

    const frame = r.world.querySelector(`[data-id="${design.root[0].id}"]`) as HTMLElement;
    expect(frame.querySelector(".frame-title")?.textContent).toBe("Card");
    expect(frame.querySelector(".frame-content")?.contains(label)).toBe(true);

    expect(r.world.style.transform).toBe("translate(48px, 48px) scale(1)");
  });

  test("selection draws a box per node and handles only for one", () => {
    const design = sample();
    const r = refs();
    const layout = computeLayout(design);

    renderCanvas(r, design, layout, view, options({ selection: [design.root[0].id, design.root[1].id] }));
    expect(r.overlay.querySelectorAll(".sel-box")).toHaveLength(2);
    expect(r.overlay.querySelectorAll(".handle")).toHaveLength(0);

    renderCanvas(r, design, layout, view, options({ selection: [design.root[1].id] }));
    expect(r.overlay.querySelectorAll(".sel-box")).toHaveLength(1);
    expect(r.overlay.querySelectorAll(".handle")).toHaveLength(8);
    expect(r.overlay.querySelector(".size-label")?.textContent).toBe("30 × 30");
    expect(r.overlay.querySelector<HTMLElement>(".handle-se")?.dataset.handle).toBe("se");
  });

  test("hover, marquee and comment pins are chrome in screen space", () => {
    const design = sample();
    const r = refs();
    renderCanvas(
      r,
      design,
      computeLayout(design),
      { zoom: 2, panX: 0, panY: 0 },
      options({
        hoverId: design.root[1].id,
        marquee: { x: 1, y: 2, w: 30, h: 40 },
        comments: [
          { id: "p1", x: 10, y: 10, text: "open", resolved: false, author: "me" },
          { id: "p2", x: 20, y: 20, text: "done", resolved: true, author: "me" },
        ],
      }),
    );

    expect(r.overlay.querySelector<HTMLElement>(".hover-box")?.style.width).toBe("60px");
    expect(r.overlay.querySelector<HTMLElement>(".marquee")?.style.height).toBe("40px");
    const pins = r.overlay.querySelectorAll<HTMLElement>(".comment-pin");
    expect(pins).toHaveLength(1);
    expect(pins[0].title).toBe("me: open");
    expect(pins[0].style.left).toBe("20px"); // world 10 * zoom 2
  });

  test("comments can be hidden and selection hides hover", () => {
    const design = sample();
    const r = refs();
    renderCanvas(
      r,
      design,
      computeLayout(design),
      view,
      options({
        showComments: false,
        selection: [design.root[1].id],
        hoverId: design.root[1].id,
        comments: [{ id: "p1", x: 0, y: 0, text: "t", resolved: false, author: "a" }],
      }),
    );
    expect(r.overlay.querySelectorAll(".comment-pin")).toHaveLength(0);
    expect(r.overlay.querySelectorAll(".hover-box")).toHaveLength(0);
  });

  test("the node being text-edited is left in the DOM untouched", () => {
    const design = sample();
    const r = refs();
    const label = design.root[0].children[0];
    renderCanvas(r, design, computeLayout(design), view, options());
    const editing = r.world.querySelector(`[data-id="${label.id}"]`) as HTMLElement;
    editing.contentEditable = "true";

    // A later render while editing must not replace the world.
    label.text = "Changed elsewhere";
    renderCanvas(r, design, computeLayout(design), view, options({ editingId: label.id }));
    expect(r.world.querySelector(`[data-id="${label.id}"]`)).toBe(editing);
    expect(editing.textContent).toBe("Hello");
  });
});

describe("fitView", () => {
  test("an empty document keeps the default camera", () => {
    const empty = createDoc("empty");
    expect(fitView(empty, computeLayout(empty), 1000, 800)).toEqual({ zoom: 1, panX: 48, panY: 48 });
  });

  test("a small document is clamped to at most 1.5x and centered", () => {
    const design = createDoc("small");
    design.root.push(createNode("rect", { name: "Box", x: 0, y: 0, w: 100, h: 100 }));
    const fitted = fitView(design, computeLayout(design), 1000, 800);

    expect(fitted.zoom).toBe(1.5);
    expect(fitted.panX).toBe((1000 - 100 * 1.5) / 2);
    expect(fitted.panY).toBe((800 - 100 * 1.5) / 2);
  });

  test("a huge document shrinks but never below 0.05", () => {
    const design = createDoc("huge");
    design.root.push(createNode("rect", { name: "Box", x: 0, y: 0, w: 1_000_000, h: 10 }));
    expect(fitView(design, computeLayout(design), 800, 600).zoom).toBe(0.05);
  });
});
