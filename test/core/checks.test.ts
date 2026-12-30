import { describe, expect, test } from "bun:test";
import { designChecks } from "../../src/core/checks/checks.ts";
import { contrastRatio } from "../../src/core/checks/contrast.ts";
import { searchCommands } from "../../src/ui/commands.ts";
import { componentOf } from "../../src/core/components/components.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";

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

describe("accessibility and translations", () => {
  const only = (kind: string, findings: string[]) => findings.filter((finding) => finding.startsWith(kind));
  const label = (text: string, y: number, link?: DesignNode["link"]) => createNode("text", { name: text, x: 20, y, w: 200, h: 30, text, link });

  test("links need a text or a telling name", () => {
    const icon = { x: 20, y: 20, w: 40, h: 40, link: { screen: "Cart" } };
    expect(only("Accessibility", checksFor(createNode("rect", { ...icon, name: "Rectangle 3" })))).toEqual([
      'Accessibility: Home: "Rectangle 3" leads somewhere but has no text; name it after what it does, for screen readers',
    ]);
    expect(only("Accessibility", checksFor(createNode("rect", { ...icon, name: "Open cart" })))).toEqual([]);
    expect(only("Accessibility", checksFor(label("Click here", 20, { screen: "Cart" })))[0]).toContain("only says “Click here”");
  });

  test("the same link text must not lead to different places", () => {
    expect(only("Accessibility", checksFor(label("Edit", 20, { screen: "A" }), label("Edit", 60, { screen: "A" })))).toEqual([]);
    expect(only("Accessibility", checksFor(label("Edit", 20, { screen: "A" }), label("Edit", 60, { screen: "B" })))).toHaveLength(1);
  });

  test("pictures need a description and fields a label", () => {
    const picture = { x: 20, y: 20, w: 40, h: 40, image: "photo" };
    expect(only("Accessibility", checksFor(createNode("image", { ...picture, name: "IMG_1.png" })))).toHaveLength(1);
    expect(only("Accessibility", checksFor(createNode("image", { ...picture, name: "Oak table" })))).toEqual([]);
    const field = createNode("rect", { name: "Input", component: "input", x: 20, y: 60, w: 200, h: 40 });
    expect(only("Accessibility", checksFor(field))).toEqual(['Accessibility: Home: "Input" is a field without a label']);
    expect(only("Accessibility", checksFor(field, label("Email", 30)))).toEqual([]);
  });

  test("a linked icon needs 3:1", () => {
    const icon = createNode("icon", { name: "Open cart", x: 20, y: 20, w: 40, h: 40, textColor: "#dddddd" });
    expect(only("Contrast", checksFor(icon))).toEqual([]);
    expect(only("Contrast", checksFor({ ...icon, link: { screen: "Cart" } }))[0]).toContain("needs 3:1");
  });

  test("missing and too long translations are found", () => {
    const doc = parseDesign(`name "App"
translations de {
  "Home_ok" "Ausgesprochen einverstanden mit allem"
}

frame "Home" 0 0 320 480 {
  text "Ok" 20 20 40 24 {
    key "Home_ok"
    text "OK"
  }
  text "Hello" 20 60 200 24 {
    text "Hello"
  }
}
`);
    const found = designChecks(doc)
      .filter(({ kind }) => kind === "Translations")
      .map(({ message }) => message);
    expect(found).toEqual([
      '1 text has no German translation, such as "Hello"',
      'Home: "Ok" does not fit its box in German: "Ausgesprochen einverstanden mit allem"',
    ]);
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
