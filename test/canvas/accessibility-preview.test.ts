import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createDoc, createNode } from "../../src/core/model.ts";
import { computeLayout } from "../../src/core/layout.ts";

const window = new Window();
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
const doc = window.document as unknown as Document;
const { renderCanvas } = await import("../../src/canvas/canvas.ts");

describe("accessibility focus rings on the canvas", () => {
  test("draws numbered rings in tab order and removes them when previewing ends", () => {
    const design = createDoc();
    const button = createNode("rect", { name: "Button", x: 10, y: 20, w: 120, h: 44 });
    design.root.push(button);
    const refs = { viewport: doc.createElement("div"), world: doc.createElement("div"), overlay: doc.createElement("div") };
    const options = {
      selection: [],
      hoverId: null,
      marquee: null,
      editingId: null,
      comments: [],
      showComments: false,
    };
    renderCanvas(
      refs,
      design,
      computeLayout(design),
      { zoom: 1, panX: 0, panY: 0 },
      {
        ...options,
        focusRings: [{ id: button.id, index: 1, role: "button" as const }],
      },
    );
    const ring = refs.overlay.querySelector<HTMLElement>(".focus-ring.button")!;
    expect(ring).toBeTruthy();
    expect(ring.dataset.focusIndex).toBe("1");
    expect(ring.style.left).toBe("10px");
    expect(refs.overlay.querySelector(".focus-order.button")?.textContent).toBe("1");
    expect(refs.overlay.querySelector<HTMLElement>(".focus-order")?.style.left).toBe("2px");

    renderCanvas(refs, design, computeLayout(design), { zoom: 1, panX: 0, panY: 0 }, options);
    expect(refs.overlay.querySelector(".focus-ring")).toBeNull();
  });
});
