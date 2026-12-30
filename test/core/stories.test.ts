import { describe, expect, test } from "bun:test";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { readFlow } from "../../src/core/flow/flow.ts";
import { describeWay, storyGaps, storySentence } from "../../src/core/flow/stories.ts";
import { coverageOf } from "../../src/core/flow/tracking.ts";
import { flowToMermaid } from "../../src/core/flow/flow-export.ts";
import { linksOf, setLinks } from "../../src/core/flow/links.ts";

const DESIGN = `name "Shop"

story "Pay" {
  tracks "SHOP-2"
  as "returning customer"
  want "to pay with \\"one\\" click"
  so "it is quick"
  step "Cart" do "Press Pay" expect "One mug"
  step "Cart" state "failed"
}

frame "Cart" 0 0 320 480 {
  radius 0
  rect "Pay" 20 20 200 40 {
    link "Done" when "the card is accepted"
    or "Cart" state "failed" when "it is not"
  }
}

frame "Cart failed" 360 0 320 480 {
  radius 0
  screen "Cart"
  state "failed"
}

frame "Done" 720 0 320 480 {
  radius 0
}
`;

describe("links with conditions", () => {
  test("round trip through the file", () => {
    const text = serializeDesign(parseDesign(DESIGN));
    expect(text).toContain('    link "Done" when "the card is accepted"\n    or "Cart" state "failed" when "it is not"\n');
    expect(text).toContain('  step "Cart" do "Press Pay" expect "One mug"\n');
    expect(serializeDesign(parseDesign(text))).toBe(text);
  });

  test("are one edge per outcome", () => {
    const flow = readFlow(parseDesign(DESIGN));
    expect(flow.edges.map(({ to, toState, when }) => [to, toState, when])).toEqual([
      ["Done", undefined, "the card is accepted"],
      ["Cart", "failed", "it is not"],
    ]);
    expect(flowToMermaid(flow)).toContain("when the card is accepted");
    expect(flow.issues.filter((issue) => /does not say when/.test(issue.message))).toEqual([]);
  });

  test("warn when an outcome has no condition", () => {
    const flow = readFlow(parseDesign(DESIGN.replace(' when "it is not"', "")));
    expect(flow.issues.map((issue) => issue.message)).toContain('"Pay" leads to several screens, but does not say when it goes where');
  });

  test("can be taken away one by one", () => {
    const pay = parseDesign(DESIGN).root[0].children[0];
    setLinks(pay, linksOf(pay).slice(1));
    expect(pay.link).toEqual({ screen: "Cart", state: "failed", when: "it is not" });
    setLinks(pay, []);
    expect("link" in pay).toBe(false);
  });

  test.each([
    ['or "Done"', /or belongs after/],
    ['link "Done" if "x"', /link expects/],
    ['link "Done" when "a" when "b"', /link expects/],
  ])("%s is refused", (line, reason) => {
    expect(() => parseDesign(`frame "A" 0 0 10 10 {\n  ${line}\n}\n`)).toThrow(reason);
  });

  test("survive in a copy of a component", () => {
    const text = `${DESIGN}\nframe "Button" 0 600 100 40 {\n  master "Button"\n  rect "Face" 0 0 100 40 {\n    link "Done"\n  }\n}\n\nframe "Copy" 200 600 100 40 {\n  instance "Button"\n  set "Face" link "Done" when "ready"\n  set "Face" or "Cart" when "not ready"\n}\n`;
    const doc = parseDesign(serializeDesign(parseDesign(text)));
    expect(linksOf(doc.root.at(-1)!.children[0])).toEqual([
      { screen: "Done", when: "ready" },
      { screen: "Cart", when: "not ready" },
    ]);
  });
});

describe("user stories", () => {
  test("read as a sentence", () => {
    const [story] = parseDesign(DESIGN).stories!;
    expect(storySentence(story)).toBe('As a returning customer, I want to pay with "one" click, so that it is quick.');
    expect(storySentence({ ...story, as: "admin", want: undefined, so: undefined })).toBe("As an admin.");
    expect(storySentence({ ...story, as: undefined, want: undefined, so: undefined })).toBe("");
  });

  test("tell how to get from one step to the next", () => {
    const doc = parseDesign(DESIGN);
    expect(describeWay(doc, doc.root[0], doc.root[1])).toBe("Press Pay, when it is not");
    doc.root[1].link = { screen: "Done", when: "the bank answers" };
    expect(describeWay(doc, doc.root[1], doc.root[2])).toBe("Wait until the bank answers");
  });

  test("show where the way ends", () => {
    const doc = parseDesign(DESIGN);
    const [story] = doc.stories!;
    expect(storyGaps(doc, story)).toEqual([]);
    story.steps.push({ screen: "Done" }, { screen: "Receipt" });
    expect(storyGaps(doc, story).map(({ step, kind }) => [step, kind])).toEqual([
      [1, "unlinked"],
      [3, "missing"],
    ]);
  });

  test("count as designs of what they stand for", () => {
    const covered = coverageOf(parseDesign(DESIGN)).get("SHOP-2")!;
    expect(covered.map(({ name }) => name)).toEqual(["Cart", "Cart · failed"]);
  });

  test("have to be closed, and keep lines they do not know", () => {
    expect(() => parseDesign('story "A" {\n  step "B"\n')).toThrow(/unclosed story/);
    const text = 'name "S"\n\nstory "A" {\n  as "B"\n  because "B"\n  step "C"\n}\n';
    expect(serializeDesign(parseDesign(text))).toBe(text);
  });
});
