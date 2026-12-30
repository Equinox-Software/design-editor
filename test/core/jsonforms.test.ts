import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { controlInfo, isLayoutElement, readElements } from "../../src/core/jsonforms/controls.ts";
import { createElementNode, importJsonForms, resizeAncestors, sizeStack } from "../../src/core/jsonforms/nodes.ts";
import {
  exportJsonForms,
  exportJsonFormsBundle,
  looksLikeUiSchema,
  parseDataSchema,
  parseUiSchema,
  readJsonFormsBundle,
} from "../../src/core/jsonforms/bundle.ts";
import { humanize, propertyScopes, resolveScope, scopeInfo } from "../../src/core/jsonforms/schema.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import type { DesignDoc, DesignNode, JsonFormsElement } from "../../src/core/design/model.ts";
import { createNode } from "../../src/core/design/model.ts";
import { jsonformsIssues } from "../../src/core/jsonforms/form-checks.ts";

const samples = join(import.meta.dir, "../..", "samples");
const dataSchema: unknown = JSON.parse(readFileSync(join(samples, "search-form.data.json"), "utf8"));
const uiSchema = JSON.parse(readFileSync(join(samples, "search-form.ui.json"), "utf8")) as JsonFormsElement;

const control = (scope: string, extra: Partial<JsonFormsElement> = {}): JsonFormsElement => ({ type: "Control", scope, ...extra });

/** Finds a child by name, recursively. */
function byName(node: DesignNode, name: string): DesignNode | undefined {
  if (node.name === name) return node;
  for (const child of node.children) {
    const found = byName(child, name);
    if (found) return found;
  }
  return undefined;
}

// ------------------------------------------------------------ schema access

describe("scope resolution", () => {
  test("resolves a top-level property", () => {
    const info = scopeInfo(dataSchema, "#/properties/city");
    expect(info.schema?.type).toBe("string");
    expect(info.key).toBe("city");
    expect(info.parent?.required).toEqual(["query"]);
  });

  test("reports required from the owning object", () => {
    expect(controlInfo(control("#/properties/query"), dataSchema).required).toBe(true);
    expect(controlInfo(control("#/properties/city"), dataSchema).required).toBe(false);
  });

  test("resolves nested properties and $refs", () => {
    const schema = {
      $defs: { City: { type: "string", enum: ["Lindau"] } },
      type: "object",
      properties: { address: { type: "object", properties: { city: { $ref: "#/$defs/City" } } } },
    };
    expect(resolveScope(schema, "#/properties/address/properties/city")?.enum).toEqual(["Lindau"]);
  });

  test("returns nothing for unknown or non-pointer scopes", () => {
    expect(resolveScope(dataSchema, "#/properties/nope")).toBeUndefined();
    expect(resolveScope(dataSchema, "properties/city")).toBeUndefined();
    expect(resolveScope(undefined, "#/properties/city")).toBeUndefined();
    expect(scopeInfo(dataSchema, undefined)).toEqual({});
  });

  test("lists every property scope for pickers", () => {
    const scopes = propertyScopes(dataSchema);
    expect(scopes).toContain("#/properties/city");
    expect(scopes).toContain("#/properties/tags");
    expect(scopes).toContain("#/properties/tags/items");
  });

  test("a shared $ref lists its scopes under every branch", () => {
    const schema = {
      $defs: { Address: { type: "object", required: ["city"], properties: { city: { type: "string" } } } },
      type: "object",
      properties: { home: { $ref: "#/$defs/Address" }, work: { $ref: "#/$defs/Address" } },
    };
    expect(propertyScopes(schema)).toEqual([
      "#/properties/home",
      "#/properties/home/properties/city",
      "#/properties/work",
      "#/properties/work/properties/city",
    ]);
    const ui: JsonFormsElement = { type: "VerticalLayout", elements: [control("#/properties/home"), control("#/properties/work")] };
    const messages = jsonformsIssues(ui, schema).map((issue) => issue.message);
    expect(messages).toContain("Required property #/properties/home/properties/city has no control");
    expect(messages).toContain("Required property #/properties/work/properties/city has no control");
  });
});

// ------------------------------------------------------------ MUI inference

describe("controlInfo", () => {
  const kind = (scope: string, extra: Partial<JsonFormsElement> = {}, schema: unknown = dataSchema): string => controlInfo(control(scope, extra), schema).kind;

  test("maps schema types to MUI renderers", () => {
    expect(controlInfo(control("#/properties/query"), dataSchema)).toMatchObject({ kind: "text", mui: "MuiTextField" });
    expect(controlInfo(control("#/properties/city"), dataSchema)).toMatchObject({ kind: "select", mui: "MuiSelect" });
    expect(controlInfo(control("#/properties/openNow"), dataSchema)).toMatchObject({ kind: "checkbox", mui: "MuiCheckbox" });
    expect(controlInfo(control("#/properties/minRating"), dataSchema)).toMatchObject({ kind: "number" });
    expect(controlInfo(control("#/properties/from"), dataSchema)).toMatchObject({ kind: "date", mui: "MuiDatePicker" });
    expect(controlInfo(control("#/properties/tags"), dataSchema)).toMatchObject({ kind: "autocomplete", mui: "MuiAutocomplete (multiple)" });
  });

  test("options switch the renderer like JSONForms testers do", () => {
    expect(kind("#/properties/city", { options: { autocomplete: true } })).toBe("autocomplete");
    expect(kind("#/properties/openNow", { options: { toggle: true } })).toBe("switch");
    expect(kind("#/properties/minRating", { options: { slider: true } })).toBe("slider");
    expect(kind("#/properties/query", { options: { multi: true } })).toBe("textarea");
    expect(kind("#/properties/sort", { options: { format: "radio" } })).toBe("radio");
  });

  test("falls back to text without a data schema", () => {
    expect(controlInfo(control("#/properties/anything")).kind).toBe("text");
  });

  test("labels prefer the control, then the schema title, then the scope", () => {
    expect(controlInfo(control("#/properties/city", { label: "Ort" }), dataSchema).label).toBe("Ort");
    expect(controlInfo(control("#/properties/city"), dataSchema).label).toBe("City");
    expect(controlInfo(control("#/properties/onlyOpen")).label).toBe("Only open");
    expect(controlInfo(control("#/properties/city", { label: false }), dataSchema).label).toBe("");
  });

  test("hints come from placeholders, defaults, choices and formats", () => {
    expect(controlInfo(control("#/properties/query", { options: { placeholder: "Find …" } }), dataSchema).hint).toBe("Find …");
    expect(controlInfo(control("#/properties/city"), dataSchema).hint).toContain("Konstanz");
    expect(controlInfo(control("#/properties/from"), dataSchema).hint).toBe("YYYY-MM-DD");
    expect(controlInfo(control("#/properties/query"), { type: "object", properties: { query: { type: "string", default: "Bodensee" } } }).hint).toBe(
      "Bodensee",
    );
  });

  test("humanizes camelCase and snake_case", () => {
    expect(humanize("onlyOpen")).toBe("Only open");
    expect(humanize("min_rating")).toBe("Min rating");
  });
});

// ------------------------------------------------------------ import

describe("importJsonForms", () => {
  test("builds a bound tree and keeps the data schema", () => {
    const doc = importJsonForms(uiSchema, dataSchema, "Search form");
    expect(doc.name).toBe("Search form");
    expect(doc.jsonforms?.dataSchema).toEqual(dataSchema);
    expect(doc.root).toHaveLength(1);

    const root = doc.root[0];
    expect(root.jsonforms).toMatchObject({ type: "VerticalLayout" });
    expect(root.stack).toMatchObject({ dir: "column" });

    const group = root.children.find((child) => child.name === "Find a place")!;
    expect(group.jsonforms).toMatchObject({ type: "Group", label: "Find a place" });
    expect(group.children[0]).toMatchObject({ type: "text", text: "Find a place" });

    const row = group.children.find((child) => child.jsonforms?.type === "HorizontalLayout")!;
    expect(row.stack?.dir).toBe("row");
    expect(row.children.map((child) => child.jsonforms?.scope)).toEqual(["#/properties/query", "#/properties/city", "#/properties/category"]);
  });

  test("control previews look like their MUI control", () => {
    const doc = importJsonForms(uiSchema, dataSchema);
    const root = doc.root[0];
    const select = byName(root, "City")!;
    expect(select.type).toBe("frame");
    expect(byName(select, "Glyph")?.text).toBe("▾");
    expect(byName(select, "Hint")?.text).toContain("Konstanz");

    const checkbox = byName(root, "Open now")!;
    expect(checkbox.children.some((child) => child.name === "Box")).toBe(true);

    const slider = byName(root, "Rating")!;
    expect(byName(slider, "Rail")).toBeDefined();
    expect(slider.children.some((child) => child.name === "Knob")).toBe(true);
  });

  test("stack frames are sized from their children", () => {
    const doc = importJsonForms(uiSchema, dataSchema);
    const row = byName(doc.root[0], "HorizontalLayout")!;
    const stacked = row.children.reduce((sum, child) => sum + child.w, 0) + row.stack!.gap * (row.children.length - 1) + row.stack!.pad * 2;
    expect(row.w).toBe(stacked);
    expect(row.h).toBe(Math.max(...row.children.map((child) => child.h)) + row.stack!.pad * 2);
  });

  test("works without a data schema and for a single control", () => {
    const doc = importJsonForms(control("#/properties/query", { options: { placeholder: "Search" } }));
    expect(doc.jsonforms).toBeUndefined();
    expect(doc.root[0].jsonforms?.type).toBe("Control");
    expect(byName(doc.root[0], "Hint")?.text).toBe("Search");
  });

  test("custom renderer elements become a small placeholder", () => {
    const doc = importJsonForms({ type: "SearchButton" });
    const node = doc.root[0];
    expect(node.jsonforms).toEqual({ type: "SearchButton" });
    expect(node.h).toBe(44);
    expect(node.children[0].text).toBe("SearchButton");
    expect(exportJsonForms(doc)).toEqual({ type: "SearchButton" });
  });

  test("wraps arrays in a VerticalLayout", () => {
    const doc = importJsonForms([control("#/properties/query"), control("#/properties/city")]);
    expect(doc.root[0].jsonforms?.type).toBe("VerticalLayout");
    expect(doc.root[0].children).toHaveLength(2);
  });

  test("rejects an empty ui schema", () => {
    expect(() => importJsonForms([])).toThrow(/no elements/);
    expect(() => importJsonForms({})).toThrow(/no elements/);
  });

  test("sizeStack is a no-op without a stack", () => {
    const node = createNode("frame", { w: 10, h: 20 });
    sizeStack(node);
    expect([node.w, node.h]).toEqual([10, 20]);
  });

  test("createElementNode builds a palette element with its preview", () => {
    const node = createElementNode({ type: "Control", scope: "#/properties/city" }, dataSchema);
    expect(node.jsonforms).toEqual({ type: "Control", scope: "#/properties/city" });
    expect(node.children.length).toBeGreaterThan(0);
    expect(node.w).toBeGreaterThan(0);
  });

  test("resizeAncestors recomputes the whole path after an edit", () => {
    const doc = importJsonForms(uiSchema, dataSchema);
    const row = byName(doc.root[0], "HorizontalLayout")!;
    const before = row.w;
    row.children.push(createElementNode({ type: "Control", scope: "#/properties/city" }, dataSchema));
    resizeAncestors(doc, row.id);
    expect(row.w).toBeGreaterThan(before);
    expect(doc.root[0].w).toBeGreaterThanOrEqual(row.w);
  });
});

// ------------------------------------------------------------ export

describe("exportJsonForms", () => {
  test("round-trips a ui schema through the design", () => {
    const doc = importJsonForms(uiSchema, dataSchema);
    expect(exportJsonForms(doc)).toEqual(uiSchema);
  });

  test("keeps options, rules and unknown keys", () => {
    const source: JsonFormsElement = {
      type: "Group",
      label: "Filters",
      i18n: "filters.group",
      rule: { effect: "HIDE", condition: { scope: "#/properties/advanced", schema: { const: false } } },
      elements: [control("#/properties/city", { options: { autocomplete: true } })],
    };
    expect(exportJsonForms(importJsonForms(source))).toEqual(source);
  });

  test("skips unbound decoration but keeps bound descendants", () => {
    const doc = importJsonForms(uiSchema);
    doc.root.push(createNode("rect", { name: "Sticker" }));
    const wrapper = createNode("frame", { name: "Decoration" });
    wrapper.children.push(createNode("text", { name: "Note", jsonforms: { type: "Label", text: "Note" } }));
    doc.root.push(wrapper);
    const exported = exportJsonForms(doc) as JsonFormsElement;
    expect(exported.type).toBe("VerticalLayout");
    expect((exported.elements as JsonFormsElement[]).map((element) => element.type)).toEqual(["VerticalLayout", "Label"]);
  });

  test("wraps several roots in a VerticalLayout", () => {
    const doc: DesignDoc = {
      name: "Multi",
      tokens: {},
      root: [
        createNode("frame", { name: "A", jsonforms: control("#/properties/a") }),
        createNode("frame", { name: "B", jsonforms: control("#/properties/b") }),
      ],
    };
    expect(exportJsonForms(doc)).toEqual({
      type: "VerticalLayout",
      elements: [control("#/properties/a"), control("#/properties/b")],
    });
  });

  test("returns null when nothing is bound", () => {
    expect(exportJsonForms({ name: "Plain", tokens: {}, root: [createNode("rect")] })).toBeNull();
  });

  test("the bundle carries the data schema too", () => {
    const doc = importJsonForms(uiSchema, dataSchema);
    expect(exportJsonFormsBundle(doc)).toEqual({ uiSchema, dataSchema });
    // Without a data schema only the layout is written.
    expect(exportJsonFormsBundle(importJsonForms(uiSchema))).toEqual({ uiSchema });
    expect(exportJsonFormsBundle({ name: "Plain", tokens: {}, root: [createNode("rect")] })).toBeNull();
  });

  test("only layouts carry elements", () => {
    expect(isLayoutElement({ type: "HorizontalLayout" })).toBe(true);
    expect(isLayoutElement({ type: "MyCustomLayout" })).toBe(true);
    expect(isLayoutElement({ type: "Control" })).toBe(false);
    expect(isLayoutElement({ type: "Label" })).toBe(false);
    expect(readElements({ type: "Group", elements: [{ type: "Control" }, 4] })).toEqual([{ type: "Control" }]);
  });
});

// ------------------------------------------------------------ issues

describe("jsonformsIssues", () => {
  const messages = (ui: JsonFormsElement | null, data: unknown = dataSchema): string[] =>
    jsonformsIssues(ui, data).map((issue) => `${issue.severity}: ${issue.message}`);

  test("the sample search form is clean", () => {
    expect(jsonformsIssues(exportJsonForms(importJsonForms(uiSchema, dataSchema)), dataSchema)).toEqual([]);
  });

  test("flags a missing ui schema", () => {
    expect(messages(null)).toEqual(["error: Nothing is bound to JSONForms yet - bind a layer or import a ui schema."]);
  });

  test("flags controls without a scope and scopes that do not exist", () => {
    expect(messages(control(""))).toContain("error: Control has no scope");
    expect(messages(control("#/properties/nope"))).toContain("error: Scope #/properties/nope does not exist in the data schema");
  });

  test("flags duplicate bindings", () => {
    const ui: JsonFormsElement = {
      type: "VerticalLayout",
      elements: [control("#/properties/city"), control("#/properties/city")],
    };
    expect(messages(ui).some((message) => message.startsWith("warning: Scope #/properties/city is bound 2 times"))).toBe(true);
  });

  test("flags required properties without a control", () => {
    const ui: JsonFormsElement = { type: "VerticalLayout", elements: [control("#/properties/city")] };
    expect(messages(ui)).toContain("warning: Required property #/properties/query has no control");
  });

  test("flags empty layouts, unlabelled groups and bad categories", () => {
    expect(jsonformsIssues({ type: "Group", elements: [] }).map((issue) => `${issue.severity}: ${issue.message}`)).toEqual([
      "warning: Group has no elements",
      "warning: Group has no label",
    ]);
    const categorization: JsonFormsElement = {
      type: "Categorization",
      elements: [{ type: "Category", label: "One", elements: [control("#/properties/city")] }, control("#/properties/query")],
    };
    expect(messages(categorization).map((message) => message.replace(/^error: /, ""))).toContain("Categorization children must be Category, found Control");
  });

  test("flags rule conditions that do not resolve", () => {
    const ui = control("#/properties/city", {
      rule: { effect: "SHOW", condition: { scope: "#/properties/nope", schema: { const: true } } },
    });
    expect(messages(ui)).toContain("warning: Rule condition #/properties/nope does not exist in the data schema");
  });

  test("warns about elements nested in a control", () => {
    const ui: JsonFormsElement = { ...control("#/properties/city"), elements: [control("#/properties/query")] };
    expect(messages(ui, undefined)).toContain("warning: Control has nested elements - JSONForms does not render them");
  });
});

// ------------------------------------------------------------ parsing

describe("messages and i18n", () => {
  test("imported labels are translated with messages and kept on the document", () => {
    const messages = { "plant.name": "Pflanzenname", "filters.group": "Filter" };
    const ui: JsonFormsElement = {
      type: "VerticalLayout",
      elements: [{ type: "Group", label: "${filters.group}", elements: [control("#/properties/name", { label: "${plant.name}" })] }],
    };
    const doc = importJsonForms(ui, undefined, "Form", messages);
    expect(doc.jsonforms?.messages).toEqual(messages);
    expect(byName(doc.root[0], "Pflanzenname")).toBeDefined();
    expect(byName(doc.root[0], "Pflanzenname")?.children.some((child) => child.type === "text" && child.text === "Pflanzenname")).toBe(true);
    expect(byName(doc.root[0], "Label")?.text).toBe("Filter");
    expect(exportJsonForms(doc)).toEqual(ui);
  });

  test("the bundle carries and reads messages too", () => {
    const messages = { "plant.name": "Pflanzenname" };
    const doc = importJsonForms(uiSchema, dataSchema, "Search form", messages);
    expect(exportJsonFormsBundle(doc)).toEqual({ uiSchema, dataSchema, messages });
    expect(readJsonFormsBundle({ uiSchema, dataSchema, messages })).toEqual({ uiSchema, dataSchema, messages });
    expect(readJsonFormsBundle({ uiSchema, messages: { broken: 5 } })).toEqual({ uiSchema });
  });
});

describe("parsing", () => {
  test("parses one element or an array", () => {
    expect(parseUiSchema('{"type":"Group"}')).toEqual({ type: "Group" });
    expect(parseUiSchema('[{"type":"Control"},{"type":"Label"}]')).toEqual({
      type: "VerticalLayout",
      elements: [{ type: "Control" }, { type: "Label" }],
    });
  });

  test("rejects bad ui schemas", () => {
    expect(() => parseUiSchema("[]")).toThrow(/empty/);
    expect(() => parseUiSchema('{"elements":[]}')).toThrow(/string "type"/);
    expect(() => parseUiSchema("nope")).toThrow();
  });

  test("parses a data schema, empty means none", () => {
    expect(parseDataSchema("  ")).toBeUndefined();
    expect(parseDataSchema('{"type":"object"}')).toEqual({ type: "object" });
    expect(() => parseDataSchema('["object"]')).toThrow(/must be a JSON object/);
    expect(() => parseDataSchema("{")).toThrow();
  });

  test("the committed sample .slate matches the sample schemas", () => {
    const doc = parseDesign(readFileSync(join(samples, "search-form.slate"), "utf8"));
    expect(exportJsonForms(doc)).toEqual(uiSchema);
    expect(doc.jsonforms?.dataSchema).toEqual(dataSchema);
  });

  test("recognizes bare ui schemas and bundles", () => {
    expect(looksLikeUiSchema(uiSchema)).toBe(true);
    expect(looksLikeUiSchema([control("#/properties/city")])).toBe(true);
    expect(looksLikeUiSchema({ type: "object", properties: {} })).toBe(false);
    expect(looksLikeUiSchema("nope")).toBe(false);

    expect(readJsonFormsBundle({ uiSchema, dataSchema })).toEqual({ uiSchema, dataSchema });
    expect(readJsonFormsBundle({ uischema: { type: "Group" }, schema: { type: "object" } })).toEqual({
      uiSchema: { type: "Group" },
      dataSchema: { type: "object" },
    });
    expect(readJsonFormsBundle(uiSchema)).toEqual({ uiSchema });
    expect(readJsonFormsBundle({ type: "object" })).toBeNull();
    expect(readJsonFormsBundle(42)).toBeNull();
  });
});
