import { describe, expect, test } from "bun:test";
import { designChecks, contrastRatio } from "../../src/core/checks.ts";
import { searchCommands } from "../../src/ui/commands.ts";
import { componentOf } from "../../src/core/components.ts";
import { parseDesign, serializeDesign } from "../../src/core/format.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/model.ts";

function checksFor(...children: DesignNode[]) {
  const doc = createDoc();
  doc.root.push(createNode("frame", { name: "Home", w: 320, h: 480, children }));
  return designChecks(doc).map((finding) => `${finding.kind}: ${finding.message}`);
}

describe("design checks", () => {
  test("a clean screen has no findings", () => {
    expect(checksFor(createNode("text", { x: 20, y: 20, text: "Hello" }))).toEqual([]);
  });

  test("contrast is measured against the box behind the text, sibling or parent", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBe(21);
    const button = createNode("rect", { x: 20, y: 20, w: 200, h: 40, fill: "#111111" });
    const label = createNode("text", { name: "Buy", x: 20, y: 28, text: "Buy", textColor: "#222222" });
    expect(checksFor(button, label)[0]).toStartWith('Contrast: Home: "Buy" has a contrast of 1.');
    expect(checksFor(button, { ...label, textColor: "#ffffff" })).toEqual([]);
  });

  test("finds cut-off text, tiny targets, clipped layers and missing tokens", () => {
    const findings = checksFor(
      createNode("text", { name: "Long", x: 10, y: 10, w: 60, h: 20, text: "far too much text for this box" }),
      createNode("rect", { name: "Dot", x: 10, y: 60, w: 12, h: 12, link: { screen: "Home" } }),
      createNode("rect", { name: "Out", x: 300, y: 100, w: 60, h: 20 }),
      createNode("rect", { name: "Gone", x: 10, y: 900, w: 60, h: 20, fill: "@nope" }),
    );
    for (const expected of ['"Long" does not fit', '"Dot" is 12 × 12', '"Out" is cut off', '"Gone" lies outside', "missing token @nope"]) {
      expect(findings.some((finding) => finding.includes(expected))).toBe(true);
    }
  });
});

test("responsive settings and components survive a round trip", () => {
  const source = `name "App"

frame "Home" 0 0 320 480 {
  frame "Row" 0 0 320 40 {
    stack row gap 8 pad 0
    wrap
    resize stretch auto
    hide-on phone tablet
    component card
  }
}
`;
  const doc = parseDesign(source);
  expect(serializeDesign(doc)).toBe(source);
  expect(doc.root[0].children[0]).toMatchObject({ stack: { wrap: true }, resize: { x: "stretch" }, hideOn: ["phone", "tablet"] });
  expect(() => parseDesign('frame "A" {\n resize wide top\n}')).toThrow(/line 2: invalid horizontal rule/);
  expect(() => parseDesign('frame "A" {\n hide-on watch\n}')).toThrow(/invalid screen size/);
  expect(() => parseDesign('frame "A" {\n wrap\n}')).toThrow(/stack row/);
});

test("a named component wins over recognition", () => {
  const button = createNode("frame", { name: "Save button", h: 40 });
  expect(componentOf(button, false)).toBe("button");
  expect(componentOf({ ...button, component: "none" }, false)).toBeNull();
  expect(componentOf({ ...button, name: "Speichern", component: "chip" }, false)).toBe("chip");
});

test("command search ranks titles over details and needs every word", () => {
  const command = (title: string, detail = "") => ({ title, detail, run: () => {} });
  const all = [command("Go to Code", "View"), command("Checkout", "Screen"), command("Label", "Checkout / Label")];
  expect(searchCommands(all, "check").map((entry) => entry.title)).toEqual(["Checkout", "Label"]);
  expect(searchCommands(all, "code go").map((entry) => entry.title)).toEqual(["Go to Code"]);
  expect(searchCommands(all, "")).toHaveLength(3);
});
