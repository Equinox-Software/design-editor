import { describe, expect, test } from "bun:test";
import { describeLayers } from "../../src/core/flow/agent-tags.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { createDoc } from "../../src/core/design/model.ts";
import { addRequirements, changeRequirement, findItems, linkable, ownItems, removeRequirement } from "../../src/core/flow/requirements.ts";
import { coverageOf, groupItems, toggleReference } from "../../src/core/flow/tracking.ts";

const DESIGN = `name "Shop"

requirement "R-1" title "Pay with a \\"saved\\" card" under "Checkout" details "No CVC\\nNo address"
requirement "R-2" title "Leave a review"

story "Pay" {
  tracks "R-1"
  step "Cart"
}

frame "Cart" 0 0 320 480 {
  radius 0
  tracks "R-1"
}
`;

describe("requirements written in the design", () => {
  test("are read and written without a change", () => {
    const doc = parseDesign(DESIGN);
    expect(doc.requirements).toEqual([
      { id: "R-1", title: 'Pay with a "saved" card', group: "Checkout", details: "No CVC\nNo address" },
      { id: "R-2", title: "Leave a review" },
    ]);
    expect(serializeDesign(doc)).toBe(DESIGN);
  });

  test("a wrong line names what is expected, and a key is there once", () => {
    expect(() => parseDesign('requirement "R-1" "Pay"')).toThrow("line 1");
    expect(() => parseDesign('requirement "R-1" title "A"\nrequirement "R-1" title "B"')).toThrow("already");
  });

  test("a pasted list becomes one requirement per line, under its headings", () => {
    const doc = createDoc();
    expect(addRequirements(doc, "First\n\n## Checkout\n- [ ] Pay by card\n2. Pay later\n", "General")).toEqual(["R-1", "R-2", "R-3"]);
    expect(doc.requirements).toEqual([
      { id: "R-1", title: "First", group: "General" },
      { id: "R-2", title: "Pay by card", group: "Checkout" },
      { id: "R-3", title: "Pay later", group: "Checkout" },
    ]);
  });

  test("a deleted one takes its links along, and numbers still in use are not given out again", () => {
    const doc = parseDesign(DESIGN);
    removeRequirement(doc, "R-1");
    expect(coverageOf(doc).size).toBe(0);
    expect(doc.stories![0].tracks).toBeUndefined();
    doc.root[0].tracks = ["R-7"];
    expect(addRequirements(doc, "Next")).toEqual(["R-8"]);
  });

  test("a change leaves out what is empty but keeps the title", () => {
    const doc = parseDesign(DESIGN);
    changeRequirement(doc, "R-1", { title: " ", group: "", details: " Quick " });
    expect(doc.requirements![0]).toEqual({ id: "R-1", title: 'Pay with a "saved" card', details: "Quick" });
  });

  test("are counted under their groups, and searched with the open ones first", () => {
    const doc = parseDesign(DESIGN);
    const items = ownItems(doc);
    const coverage = coverageOf(doc);
    expect(groupItems(items, coverage).map(({ head, items: { length }, designed }) => [head?.title, length, designed])).toEqual([
      ["Checkout", 1, 1],
      ["Written in this design", 1, 0],
    ]);
    expect(linkable(items).map(({ ref }) => ref)).toEqual(["R-1", "R-2"]);
    expect(findItems(items, "", coverage).map(({ ref }) => ref)).toEqual(["R-2", "R-1"]);
    expect(findItems(items, "card PAY", coverage).map(({ ref }) => ref)).toEqual(["R-1"]);
  });

  test("a second click on all of the layers takes the link away", () => {
    const doc = parseDesign(DESIGN);
    toggleReference(doc.root, "R-2");
    expect(doc.root[0].tracks).toEqual(["R-1", "R-2"]);
    toggleReference(doc.root, "R-1");
    expect(doc.root[0].tracks).toEqual(["R-2"]);
  });

  test("an agent is told what they say", () => {
    const doc = parseDesign(DESIGN);
    expect(describeLayers(doc, computeLayout(doc), [{ id: doc.root[0].id }])).toContain('Covers: R-1 "Pay with a "saved" card" (No CVC No address)');
  });
});
