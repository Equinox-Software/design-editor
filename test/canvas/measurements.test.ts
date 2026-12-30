import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { addRulerGuide, moveRulerGuide, removeRulerGuide, spacingMeasurements } from "../../src/core/geometry/measurements.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";

function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document;
  (globalThis as unknown as { window: unknown }).window = window;
  return window.document;
}
const doc = setupDom();
const { renderCanvas } = await import("../../src/canvas/canvas.ts");
const { computeLayout } = await import("../../src/core/geometry/layout.ts");

describe("spacing measurements", () => {
  test("measures gaps to the nearest neighbor on every side", () => {
    const dragged = { x: 100, y: 100, w: 50, h: 50 };
    const neighbors = [
      { x: 180, y: 110, w: 40, h: 20 }, // right gap 30
      { x: 20, y: 120, w: 40, h: 20 }, // left gap 40
      { x: 110, y: 170, w: 20, h: 30 }, // below gap 20
      { x: 110, y: 30, w: 20, h: 50 }, // above gap 20
      { x: 210, y: 110, w: 10, h: 10 }, // farther right, ignored
      { x: 500, y: 500, w: 10, h: 10 }, // not aligned at all
    ];
    const found = spacingMeasurements(dragged, neighbors);
    const byKey = Object.fromEntries(found.map((entry) => [`${entry.axis}:${entry.from}-${entry.to}`, entry]));
    expect(byKey["x:150-180"]).toMatchObject({ at: 120, label: "30" });
    expect(byKey["x:60-100"]).toMatchObject({ at: 130, label: "40" });
    expect(byKey["y:150-170"]).toMatchObject({ at: 120, label: "20" });
    expect(byKey["y:80-100"]).toMatchObject({ at: 120, label: "20" });
    expect(found).toHaveLength(4);
  });

  test("ignores gaps over the distance limit and layers that only touch", () => {
    const found = spacingMeasurements({ x: 0, y: 0, w: 10, h: 10 }, [{ x: 1000, y: 0, w: 10, h: 10 }]);
    expect(found).toEqual([]);
    const touching = spacingMeasurements({ x: 0, y: 0, w: 10, h: 10 }, [{ x: 10, y: 0, w: 10, h: 10 }]);
    expect(touching.map((entry) => entry.label)).toEqual(["0"]);
  });
});

describe("ruler guides", () => {
  test("adds, moves and removes guides in the document", () => {
    const design = createDoc("guides");
    const a = addRulerGuide(design, "x", 40.26);
    const b = addRulerGuide(design, "y", 90);
    expect(a.id).not.toBe(b.id);
    expect(design.guides).toEqual([
      { id: a.id, axis: "x", at: 40.3 },
      { id: b.id, axis: "y", at: 90 },
    ]);
    expect(moveRulerGuide(design, a.id, 55.5)).toBe(true);
    expect(moveRulerGuide(design, "missing", 1)).toBe(false);
    expect(design.guides?.[0].at).toBe(55.5);
    expect(removeRulerGuide(design, a.id)).toBe(true);
    expect(removeRulerGuide(design, a.id)).toBe(false);
    expect(design.guides).toHaveLength(1);
    removeRulerGuide(design, b.id);
    expect(design.guides).toBeUndefined();
  });

  test("canvas overlay draws guides, measurements and the drag readout", () => {
    const design = createDoc("overlay");
    const box = createNode("rect", { name: "Box", x: 0, y: 0, w: 100, h: 100 });
    design.root.push(box);
    const refs = () => ({ viewport: doc.createElement("div"), world: doc.createElement("div"), overlay: doc.createElement("div") });
    const r = refs();
    renderCanvas(
      r,
      design,
      computeLayout(design),
      { zoom: 1, panX: 0, panY: 0 },
      {
        selection: [box.id],
        hoverId: null,
        marquee: null,
        editingId: null,
        comments: [],
        showComments: false,
        rulerGuides: [
          { id: "g1", axis: "x", at: 50 },
          { id: "g2", axis: "y", at: 80 },
        ],
        measurements: [{ axis: "x", at: 50, from: 100, to: 130, label: "30" }],
        dragReadout: { x: 10, y: 20, w: 30, h: 40 },
      },
    );
    expect(r.overlay.querySelectorAll(".ruler-guide")).toHaveLength(2);
    expect(r.overlay.querySelector<HTMLElement>('.ruler-guide[data-guide-id="g1"]')?.dataset.guideId).toBe("g1");
    expect(r.overlay.querySelector<HTMLElement>('.ruler-guide[data-guide-id="g1"]')?.style.left).toBe("50px");
    expect(r.overlay.querySelector<HTMLElement>('.ruler-guide[data-guide-id="g2"]')?.style.top).toBe("80px");
    expect(r.overlay.querySelector(".measure-line")).toBeTruthy();
    expect(r.overlay.querySelector(".measure-label")?.textContent).toBe("30 px");
    expect(r.overlay.querySelector(".drag-readout")?.textContent).toBe("10, 20 · 30 × 40");
  });
});
