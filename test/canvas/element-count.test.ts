import { expect, test } from "bun:test";
import { join } from "node:path";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import type { DesignDoc } from "../../src/core/design/model.ts";
import { Window } from "../window.ts";

const window = new Window();
Object.assign(globalThis, { window, document: window.document });
const { renderCanvas } = await import("../../src/canvas/canvas.ts");

/** The browser goes through every element in each frame of a zoom. */
const ELEMENTS_PER_LAYER = 4;

function elementsPerLayer(design: DesignDoc): number {
  const make = (): HTMLElement => window.document.createElement("div");
  const refs = { viewport: make(), world: make(), overlay: make() };
  const layout = computeLayout(design);
  renderCanvas(
    refs,
    design,
    layout,
    { zoom: 1, panX: 0, panY: 0 },
    { selection: [], hoverId: null, marquee: null, editingId: null, comments: [], showComments: false },
  );
  return refs.world.querySelectorAll(":not(svg *)").length / layout.size;
}

test("a layer takes few elements", async () => {
  const folder = join(import.meta.dir, "../../samples");
  for (const name of [...new Bun.Glob("*.slate").scanSync({ cwd: folder })].sort())
    expect(elementsPerLayer(parseDesign(await Bun.file(join(folder, name)).text())), name).toBeWithin(1, ELEMENTS_PER_LAYER);
});
