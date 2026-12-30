import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { renderCanvas, type CanvasRefs } from "../../src/canvas/canvas.ts";
import { screenToWorld, worldToScreen } from "../../src/canvas/coordinates.ts";
import type { RenderOptions } from "../../src/canvas/render-options.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { icons } from "../../src/core/icons/icons.ts";
import { join } from "node:path";
import { parseIconSet } from "../../src/core/icons/icon-set.ts";

const materialIcons = parseIconSet(
  new TextDecoder().decode(Bun.gunzipSync(await Bun.file(join(import.meta.dir, "../..", "data", "icons-ic.json.gz")).bytes())),
);
icons.useSet(materialIcons);

// canvas.ts builds real elements - give it a DOM without a browser.
function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document;
  return window.document;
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
    expect(r.overlay.querySelector<HTMLElement>('.handle[data-handle="se"]')?.dataset.handle).toBe("se");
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

  test("reuses the world and node elements across renders", () => {
    const design = sample();
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const inner = r.world.querySelector(".world-inner");
    const frame = r.world.querySelector(`[data-id="${design.root[0].id}"]`);

    renderCanvas(r, design, computeLayout(design), view, options({ selection: [design.root[0].id] }));
    expect(r.world.querySelector(".world-inner")).toBe(inner);
    expect(r.world.querySelector(`[data-id="${design.root[0].id}"]`)).toBe(frame);
  });

  test("updates only the properties that changed", () => {
    const design = sample();
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const dot = design.root[1];
    const element = r.world.querySelector(`[data-id="${dot.id}"]`) as HTMLElement;
    expect(element.style.left).toBe("400px");

    dot.x = 123;
    dot.fill = "#00ff00";
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(r.world.querySelector(`[data-id="${dot.id}"]`)).toBe(element);
    expect(element.style.left).toBe("123px");
    expect(element.style.background).toBe("#00ff00");
  });

  test("reorders in place and drops removed nodes", () => {
    const design = sample();
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const [frame, dot] = design.root;
    const frameEl = r.world.querySelector(`[data-id="${frame.id}"]`);
    const dotEl = r.world.querySelector(`[data-id="${dot.id}"]`);

    design.root.reverse();
    renderCanvas(r, design, computeLayout(design), view, options());
    const children = [...(r.world.querySelector(".world-inner") as HTMLElement).children];
    expect(children).toEqual([dotEl as HTMLElement, frameEl as HTMLElement]);

    design.root.splice(0, 1); // remove the dot
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(r.world.querySelector(`[data-id="${dot.id}"]`)).toBeNull();
  });

  test("hidden nodes are hidden, not dropped, and come back", () => {
    const design = sample();
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const dot = design.root[1];
    const element = r.world.querySelector(`[data-id="${dot.id}"]`) as HTMLElement;
    dot.visible = false;
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(element.style.display).toBe("none");
    dot.visible = true;
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(element.style.display).toBe("");
  });

  test("review mode shows selection without editing handles", () => {
    const design = sample();
    const r = refs();
    const layout = computeLayout(design);
    renderCanvas(r, design, layout, view, options({ selection: [design.root[1].id], readOnly: true }));
    expect(r.overlay.querySelectorAll(".sel-box")).toHaveLength(1);
    expect(r.overlay.querySelectorAll(".handle")).toHaveLength(0);
  });

  test("a token change repaints its users", () => {
    const design = sample();
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const dot = r.world.querySelector(`[data-id="${design.root[1].id}"]`) as HTMLElement;
    expect(dot.style.background).toBe("#ff0000");
    design.tokens.accent = "#00ff00";
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(dot.style.background).toBe("#00ff00");
  });

  test("JSONForms layers carry their renderer as generated content", () => {
    const design = createDoc("jf");
    const node = createNode("frame", { name: "City", jsonforms: { type: "Control", scope: "#/properties/city" } });
    design.root.push(node);
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const element = r.world.querySelector(`[data-id="${node.id}"]`) as HTMLElement;
    expect(element.dataset.jf).toBe("MuiTextField");
    expect(element.textContent).not.toContain("MuiTextField");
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
  test("the frame title being edited is left in the DOM untouched", () => {
    const design = sample();
    const r = refs();
    const frame = design.root[0];
    renderCanvas(r, design, computeLayout(design), view, options());
    const title = r.world.querySelector(`[data-id="${frame.id}"] > .frame-title`) as HTMLElement;
    title.textContent = "Typing a new name";

    frame.name = "Changed elsewhere";
    renderCanvas(r, design, computeLayout(design), view, options({ editingTitleId: frame.id }));
    expect(r.world.querySelector(`[data-id="${frame.id}"] > .frame-title`)).toBe(title);
    expect(title.textContent).toBe("Typing a new name");

    renderCanvas(r, design, computeLayout(design), view, options());
    expect(title.textContent).toBe("Changed elsewhere");
  });
});

describe("icon layers", () => {
  test("renders the MUI glyph and swaps it when the variant changes", () => {
    const design = createDoc("icons");
    const node = createNode("icon", { name: "Home", icon: { set: "ic", name: "baseline-home" }, x: 10, y: 10, w: 32, h: 32, textColor: "#ff0000" });
    design.root.push(node);
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const wrapper = r.world.querySelector(`[data-id="${node.id}"]`) as HTMLElement;
    const svg = wrapper.querySelector("svg.icon-glyph")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    const filled = svg.innerHTML;
    expect(filled).toStartWith("<path");
    expect(wrapper.style.color).not.toBe("");

    node.icon = { set: "ic", name: "outline-home" };
    renderCanvas(r, design, computeLayout(design), view, options());
    expect(svg.innerHTML).not.toBe(filled);
  });

  test("uses the glyph's own viewBox", () => {
    const ref = { set: "canvas-test-set", name: "blob" } as const;
    icons.cacheGlyph(ref, { body: '<circle r="3"/>', width: 16, height: 16 });
    const design = createDoc("icons");
    const node = createNode("icon", { name: "Blob", icon: ref });
    design.root.push(node);
    const r = refs();
    renderCanvas(r, design, computeLayout(design), view, options());
    const svg = r.world.querySelector(`[data-id="${node.id}"] svg.icon-glyph`)!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 16 16");
    expect(svg.innerHTML).toContain('circle r="3"');
  });
});
