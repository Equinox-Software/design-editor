import { describe, expect, test } from "bun:test";
import { designChecks } from "../../src/core/checks/checks.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import type { DesignDoc, DesignNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { Random, randomDesign, randomLayer } from "../random-design.ts";
import { subtree, walkNodes } from "../../src/core/design/tree.ts";

const SEEDS = Array.from({ length: 200 }, (_, seed) => seed);

/** The design without what a file does not keep: the ids of a session and pictures nobody shows. */
function kept(design: DesignDoc): DesignDoc {
  const copy = structuredClone(design);
  let showsPicture = false;
  walkNodes(copy.root, (node) => {
    node.id = "";
    showsPicture ||= node.image !== undefined;
  });
  if (!showsPicture) delete copy.images;
  return copy;
}

const layers = (design: DesignDoc): DesignNode[] => design.root.flatMap(subtree);

const EDITS: Array<(design: DesignDoc, random: Random) => void> = [
  (design, random) => Object.assign(random.pick(layers(design)), { x: random.size(-200, 200), y: random.size(-200, 200) }),
  (design, random) => Object.assign(random.pick(layers(design)), { w: random.size(1, 300), h: random.size(1, 300) }),
  (design, random) => void (random.pick(layers(design)).visible = random.chance(0.5)),
  (design, random) => void random.pick(layers(design).filter(({ type }) => type === "frame")).children.unshift(randomLayer(random, 3)),
  (design, random) => void random.pick(layers(design)).children.pop(),
];

describe("random designs", () => {
  test("are the same after writing and reading", () => {
    for (const seed of SEEDS) {
      const design = randomDesign(seed);
      const text = serializeDesign(design);
      const read = parseDesign(text);
      expect({ seed, ...kept(read) }).toEqual({ seed, ...kept(design) });
      expect([seed, serializeDesign(read)]).toEqual([seed, text]);
    }
  });

  test("get a box with real numbers for every layer that is shown", () => {
    for (const seed of SEEDS) {
      const design = randomDesign(seed);
      for (const entry of computeLayout(design).values()) {
        const box = [entry.x, entry.y, entry.w, entry.h];
        expect([seed, entry.node.id, ...box.map(Number.isFinite), entry.w >= 0, entry.h >= 0]).toEqual([
          seed,
          entry.node.id,
          true,
          true,
          true,
          true,
          true,
          true,
        ]);
      }
    }
  });

  test("are checked without a crash, twice with the same result", () => {
    for (const seed of SEEDS) {
      const design = randomDesign(seed);
      expect([seed, designChecks(design)]).toEqual([seed, designChecks(structuredClone(design))]);
    }
  });

  test("are where they were after undoing everything, and complete after redoing it", () => {
    for (const seed of SEEDS) {
      const random = new Random(seed + 1000);
      const editor = new Editor(randomDesign(seed));
      const versions = [serializeDesign(editor.doc)];
      for (let step = 0; step < 12; step++) {
        const edit = random.pick(EDITS);
        const before = serializeDesign(editor.doc);
        editor.update((design) => edit(design, random), `Step ${step}`);
        const after = serializeDesign(editor.doc);
        if (after !== before) versions.push(after);
        expect([seed, step, [...editor.layout()]]).toEqual([seed, step, [...computeLayout(editor.doc)]]);
      }
      while (editor.canUndo()) editor.undo();
      expect([seed, serializeDesign(editor.doc)]).toEqual([seed, versions[0]]);
      while (editor.canRedo()) editor.redo();
      expect([seed, serializeDesign(editor.doc)]).toEqual([seed, versions.at(-1)!]);
    }
  });
});
