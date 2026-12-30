import { createComponentLayer } from "../../src/core/components/component-layers.ts";
import { describe, expect, test } from "bun:test";
import {
  COMPONENTS,
  componentsFor,
  componentsLacking,
  FRAMEWORKS,
  componentOf,
  emphasisOf,
  missingComponents,
  supportsComponent,
  type Framework,
} from "../../src/core/components/components.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { parseDesign } from "../../src/core/format/parse.ts";

const box = (name: string, h: number, partial: Partial<DesignNode> = {}): DesignNode => createNode("frame", { name, w: 272, h, ...partial });

test("recognizes components by name, size and content", () => {
  const label = createNode("text", { align: "center" });
  expect(componentOf(box("Home", 480), true)).toBe("screen");
  expect(componentOf(box("Sign in button", 44), false)).toBe("button");
  expect(componentOf(box("Checkout", 44, { link: { screen: "Pay" } }), false)).toBe("button");
  expect(componentOf(box("Go", 40, { children: [label] }), false)).toBe("button");
  expect(componentOf(box("Search bar", 40, { link: { screen: "Search" } }), false)).toBe("input");
  expect(componentOf(box("Chip Natur", 28, { children: [label] }), false)).toBe("chip");
  expect(componentOf(box("Product card", 140), false)).toBe("card");
  expect(componentOf(createNode("rect", { name: "Box", w: 18, h: 18 }), false)).toBe("checkbox");
  expect(componentOf(createNode("rect", { name: "Divider", h: 1 }), false)).toBe("divider");
});

test("leaves pictures, text and invisible layout boxes alone", () => {
  expect(componentOf(createNode("rect", { name: "Cover", h: 180 }), false)).toBeNull();
  expect(componentOf(createNode("text"), false)).toBeNull();
  expect(componentOf(box("Row", 200, { fill: "none" }), false)).toBeNull();
});

test("strong fills are emphasized, also through tokens", () => {
  const doc = createDoc();
  doc.tokens.accent = "#4F6BF0";
  expect(emphasisOf(doc, box("Button", 40, { fill: "@accent" }))).toBe("filled");
  expect(emphasisOf(doc, box("Button", 40, { fill: "#FFFFFF" }))).toBe("outlined");
  expect(emphasisOf(doc, box("Button", 40, { fill: "none" }))).toBe("outlined");
});

describe("frameworks", () => {
  test("each framework offers a different set of components", () => {
    const mui = componentsFor("mui").map((spec) => spec.id);
    const egui = componentsFor("egui").map((spec) => spec.id);
    const daisy = componentsFor("daisyui").map((spec) => spec.id);
    expect(mui).toEqual(expect.arrayContaining(["button", "card", "switch", "alert", "table"]));
    expect(egui).toContain("button");
    expect(egui).not.toContain("alert");
    expect(egui).not.toContain("table");
    expect(daisy).toContain("skeleton");
    expect(supportsComponent("mui", "chip")).toBe(true);
    expect(supportsComponent("egui", "chip")).toBe(false);
    expect(mui).toEqual(expect.arrayContaining(["autocomplete", "app-bar", "stepper", "pagination"]));
    expect(daisy).toEqual(expect.arrayContaining(["hero", "stat", "carousel", "kbd"]));
    expect(egui).toEqual(expect.arrayContaining(["window", "color-button", "number-field"]));
  });

  test("what a framework has and what it lacks make up the whole catalog", () => {
    for (const { id } of FRAMEWORKS) {
      const all = [...componentsFor(id), ...componentsLacking(id)].map((spec) => spec.id);
      expect(all.toSorted()).toEqual([...COMPONENTS].toSorted());
    }
  });

  test("missing components name every layer that uses one the framework lacks", () => {
    const doc = createDoc("warn");
    const chip = createNode("frame", { name: "Tag chip", component: "chip" });
    const table = createNode("frame", { name: "Orders table", component: "table" });
    const button = createNode("frame", { name: "Save button", component: "button" });
    doc.root.push(createNode("frame", { name: "Home", children: [chip, table, button] }));
    const missing = missingComponents(doc, "egui");
    expect(missing.map((entry) => entry.component)).toEqual(["chip", "table"]);
    expect(missing[0].layers).toEqual(["Tag chip"]);
    expect(missingComponents(doc, "mui")).toEqual([]);
  });

  test("every catalog component builds a layer that survives the .slate format", () => {
    for (const id of COMPONENTS) {
      const layer = createComponentLayer(id);
      expect(layer.name.length).toBeGreaterThan(0);
      const doc = createDoc("kit");
      doc.root.push(createNode("frame", { name: "Home", children: [layer] }));
      const parsed = parseDesign(serializeDesign(doc));
      expect(parsed.root[0].children).toHaveLength(1);
      expect(serializeDesign(parsed)).toContain("component ");
    }
  });

  test("ready-made components are recognized and supported by at least one framework", () => {
    for (const id of COMPONENTS) {
      const layer = createComponentLayer(id);
      const frameworks: Framework[] = ["mui", "egui", "daisyui"];
      expect(frameworks.some((framework) => supportsComponent(framework, id))).toBe(true);
      if (layer.component !== "none") expect(layer.component).toBe(id);
    }
  });
});
