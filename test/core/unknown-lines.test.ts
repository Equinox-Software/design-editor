import { describe, expect, test } from "bun:test";
import { designChecks } from "../../src/core/checks/checks.ts";
import { createInstance, instancesOf, resetInstance } from "../../src/core/components/instances.ts";
import { createNode, type DesignDoc } from "../../src/core/design/model.ts";
import { compareDesigns } from "../../src/core/editing/compare.ts";
import { copyLayers, pasteLayers } from "../../src/core/editing/clipboard.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { parseWithLibraries } from "../../src/core/format/library.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { SLATE_PROPERTIES } from "../../src/core/format/words.ts";
import { Random, randomDesign } from "../random-design.ts";

const SEEDS = Array.from({ length: 200 }, (_, seed) => seed);
const WORDS = ["opacty", "glow", "fil", "constructor", "x-new", "frames", "jf-later", "Ünknown", "42"];
const VALUES = ["", " 1 2", ' "Say \\"hi\\""', "  two   spaces", ' {"a":{"b":[1]}}', " @ink #112233", ' "{"', " # note"];
const randomLine = (random: Random): string => random.pick(WORDS) + random.pick(VALUES);

/** A random design that also has a component, a copy of it with changes, and a story. */
function fullDesign(seed: number): DesignDoc {
  const design = randomDesign(seed);
  const master = createNode("frame", { name: "Card", master: "Card", w: 200, h: 80, clip: true });
  master.children.push(createNode("text", { name: "Title" }), createNode("rect", { name: "Box" }));
  const copy = createInstance(master, { x: 300, y: 0 });
  copy.task = "Check it";
  Object.assign(copy.children[0], { text: "Other", textColor: "@ink" });
  copy.children[1].fill = "#445566";
  design.root.push(createNode("frame", { name: "Parts", children: [master, copy] }));
  design.stories = [{ id: "s", name: "Buy", as: "guest", steps: [{ screen: "Home" }, { screen: "Cart", action: "Press Pay" }] }];
  return design;
}

/** The lines after which another one belongs to a layer or a story, not to the design itself. */
function placesInBlocks(lines: readonly string[]): number[] {
  const start = lines.findIndex((line) => /^story /.test(line));
  let depth = 0;
  return lines.flatMap((line, index) => {
    if (index < start) return [];
    if (line.endsWith("{")) depth += 1;
    else if (line.trim() === "}") depth -= 1;
    return depth > 0 ? [index] : [];
  });
}

const messages = (doc: DesignDoc): string[] =>
  designChecks(doc)
    .filter(({ message }) => message.includes("has no effect"))
    .map(({ message }) => message);

describe("lines Slate does not know", () => {
  test("come back unchanged from every place of every kind of block", () => {
    for (const seed of SEEDS) {
      const random = new Random(seed + 5000);
      const lines = serializeDesign(fullDesign(seed)).split("\n");
      const places = placesInBlocks(lines);
      const chosen = new Set(Array.from({ length: 12 }, () => random.pick(places)));
      const text = lines
        .flatMap((line, index) => {
          if (!chosen.has(index)) return [line];
          const indent = /^ */.exec(line)![0] + (line.endsWith("{") ? "  " : "");
          return [line, ...Array.from({ length: random.int(1, 2) }, () => indent + randomLine(random))];
        })
        .join("\n");
      const read = parseDesign(text);
      expect([seed, serializeDesign(read)]).toEqual([seed, text]);
      expect([seed, serializeDesign(structuredClone(read))]).toEqual([seed, text]);
    }
  });

  test("do not change the design around them", () => {
    const plain = fullDesign(1);
    const lines = serializeDesign(plain).split("\n");
    const places = new Set(placesInBlocks(lines));
    const text = lines.flatMap((line, index) => (places.has(index) ? [line, "glow 1"] : [line])).join("\n");
    const withoutUnknown = JSON.stringify(parseDesign(text), (key, value: unknown) => (["id", "part", "unknown"].includes(key) ? undefined : value));
    const expected = JSON.stringify(parseDesign(lines.join("\n")), (key, value: unknown) => (["id", "part"].includes(key) ? undefined : value));
    expect(withoutUnknown).toBe(expected);
  });

  test("stay behind the property they followed when that gets another value or goes away", () => {
    const doc = parseDesign('frame "A" 0 0 10 10 {\n  fill #111111\n  glow 1\n  radius 3\n  rect "B" 0 0 1 1 {\n  }\n  shine 2\n}\n');
    doc.root[0].fill = "#222222";
    expect(serializeDesign(doc)).toContain("  fill #222222\n  glow 1\n  radius 3\n  rect");
    doc.root[0].children = [];
    doc.root[0].fill = "#FFFFFF";
    expect(serializeDesign(doc)).toContain('frame "A" 0 0 10 10 {\n  radius 3\n  glow 1\n  shine 2\n}');
  });

  test("survive undo, copy and paste", () => {
    const text = 'name "A"\n\nframe "A" 0 0 90 90 {\n  rect "B" 0 0 9 9 {\n    glow 1\n  }\n}\n';
    const editor = new Editor(parseDesign(text));
    editor.update((doc) => void (doc.root[0].children[0].x = 5), "Move");
    editor.undo();
    expect(serializeDesign(editor.doc)).toBe(text);
    const target = parseDesign('frame "C" 0 0 90 90 {\n}\n');
    pasteLayers(target, copyLayers(editor.doc, [editor.doc.root[0].children[0].id]), { selection: [target.root[0].id], center: { x: 0, y: 0 } });
    expect(serializeDesign(target)).toContain("glow 1");
  });

  test("are no difference between two files when only their line moved", () => {
    const before = parseDesign('frame "A" 0 0 9 9 {\n  glow 1\n}\n');
    const changes = (text: string): string[] =>
      compareDesigns(before, parseDesign(text)).screens.flatMap(({ layers }) => layers.flatMap(({ details }) => details));
    expect(changes('\n\nframe "A" 0 0 9 9 {\n  glow 1\n}\n')).toEqual([]);
    expect(changes('frame "A" 0 0 9 9 {\n  glow 2\n}\n')).toEqual(["unknown lines changed"]);
  });

  test("are reported with their line and the closest name", () => {
    const doc = parseDesign(
      'name "A"\n\nstory "Buy" {\n  wants "x"\n}\n\nframe "Home" 0 0 390 844 {\n  start\n  opacty 0.5\n  zzzzzz 1\n  set "Label" fill #ffffff\n}\n',
    );
    expect(messages(doc)).toEqual([
      '"Home", line 9 has no effect: "opacty" is no property - did you mean "opacity"?',
      '"Home", line 10 has no effect: "zzzzzz" is no property',
      '"Home", line 11 has no effect: "set" only has an effect in a copy of a component',
      'Story "Buy", line 4 has no effect: "wants" is no line of a story - did you mean "want"?',
    ]);
    const [first] = designChecks(doc).filter(({ value }) => value === "line 9");
    expect(first).toMatchObject({ severity: "warning", layer: "Home", nodeId: doc.root[0].id });
  });
});

describe("lines of a copy that have no effect", () => {
  const design = (lines: string): string =>
    `name "Copies"\n\nframe "Home" 0 0 390 844 {\n  frame "Card" 0 0 200 80 {\n    master "Card"\n    text "Title" 0 0 200 32 {\n    }\n  }\n  frame "Card" 0 100 200 80 {\n    instance "Card"\n${lines}  }\n}\n`;

  test("are kept and explained", () => {
    const text = design(
      '    set "" radius 4\n    set "Title" text "New"\n    set "Title" fil #ff0000\n    set "Title" shadow #000000 0 1 2 0\n    set "Titel" color #ff0000\n    opacity 0.5\n    slot "x"\n',
    );
    const doc = parseDesign(text);
    expect(serializeDesign(doc)).toBe(text);
    const [copy] = instancesOf(doc, "Card");
    expect([copy.radius, copy.children[0].text, copy.children[0].shadow, copy.opacity]).toEqual([4, "New", undefined, 1]);
    expect(messages(doc)).toEqual([
      '"Card", line 13 has no effect: "fil" is no property - did you mean "fill"?',
      '"Card", line 14 has no effect: "shadow" cannot be set on a part of a copy',
      '"Card", line 15 has no effect: "Card" has no part "Titel" - did you mean "Title"?',
      '"Card", line 16 has no effect: a copy takes "opacity" from its component - write set "" opacity 0.5',
      '"Card", line 17 has no effect: a copy takes "slot" from its component',
    ]);
    resetInstance(doc, copy);
    expect(serializeDesign(doc)).toContain('set "Titel" color #ff0000');
  });

  test("a new copy does not take over the unknown lines of its component", () => {
    const doc = parseDesign('frame "Card" 0 0 200 80 {\n  master "Card"\n  glow 1\n  rect "Box" 0 0 9 9 {\n    glow 2\n  }\n}\n');
    doc.root.push(createInstance(doc.root[0], { x: 300, y: 0 }));
    expect(messages(parseDesign(serializeDesign(doc)))).toHaveLength(2);
    expect(messages(doc)).toHaveLength(2);
  });

  test("what a copy changes is not lost while its library is missing", async () => {
    const text =
      'name "Uses"\n\nuse "kit.slate"\n\nframe "Home" 0 0 390 844 {\n  frame "Card" 0 100 200 80 {\n    instance "Card"\n    set "Title" text "New"\n    set "Title" size 20\n  }\n}\n';
    const kit = 'frame "Card" 0 0 200 80 {\n  master "Card"\n  text "Title" 0 0 200 32 {\n  }\n}\n';
    const alone = await parseWithLibraries(text, null, async () => null);
    expect(serializeDesign(alone)).toBe(text);
    expect(messages(alone)).toEqual([]);
    expect(messages(parseDesign(text))).toEqual(['"Card", line 8 has no effect: there is no component "Card"']);
    const whole = await parseWithLibraries(serializeDesign(alone), "home.slate", async () => kit);
    expect(instancesOf(whole, "Card")[0].children[0]).toMatchObject({ text: "New", fontSize: 20 });
  });
});

test("nothing known counts as unknown", () => {
  expect(Object.keys(SLATE_PROPERTIES).filter((word) => WORDS.includes(word))).toEqual([]);
  for (const seed of SEEDS) expect(messages(parseDesign(serializeDesign(fullDesign(seed))))).toEqual([]);
});
