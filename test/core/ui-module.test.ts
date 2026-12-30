import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { exportForm, importForm } from "../../mcp/forms.ts";
import { designChecks } from "../../src/core/checks/checks.ts";
import { readFlow } from "../../src/core/flow/flow.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { exportJsonFormsBundle, readJsonFormsBundle } from "../../src/core/jsonforms/bundle.ts";
import { formContext } from "../../src/core/jsonforms/controls.ts";
import { moduleIcon } from "../../src/core/jsonforms/module-parts.ts";
import { importJsonForms } from "../../src/core/jsonforms/nodes.ts";
import { adoptCanvasEdits, bindPage, leadsTo, pageAt, redrawModuleElement, refreshUiModule } from "../../src/core/jsonforms/ui-module.ts";
import { createNode, type DesignDoc, type DesignNode, type JsonFormsElement } from "../../src/core/design/model.ts";
import { walkNodes } from "../../src/core/design/tree.ts";
import { jsonformsIssues } from "../../src/core/jsonforms/form-checks.ts";
import { refreshLabelNode, relabelElement } from "../../src/core/jsonforms/control-preview.ts";

interface ModuleFile {
  formatVersion: number;
  schema: { properties: Record<string, Record<string, unknown>> };
  uischema: JsonFormsElement & { elements: Array<JsonFormsElement & { elements: JsonFormsElement[] }> };
}

const source = readFileSync(join(import.meta.dir, "../../samples/items-module.json"), "utf8");
const sample = (): ModuleFile => JSON.parse(source) as ModuleFile;

function open(file: ModuleFile = sample()): DesignDoc {
  const bundle = readJsonFormsBundle(file)!;
  return importJsonForms(bundle.uiSchema, bundle.dataSchema, "Items", bundle.messages, bundle.formatVersion, bundle.envelope);
}

const exported = (doc: DesignDoc): ModuleFile => exportJsonFormsBundle(doc) as unknown as ModuleFile;

function all(doc: DesignDoc, matches: (node: DesignNode) => boolean): DesignNode[] {
  const found: DesignNode[] = [];
  walkNodes(doc.root, (node) => {
    if (matches(node)) found.push(node);
  });
  return found;
}
const bound = (doc: DesignDoc, type: string): DesignNode => all(doc, (node) => node.jsonforms?.type === type)[0];
const problems = (file: ModuleFile): string[] => jsonformsIssues(file.uischema, file.schema).map(({ severity, message }) => `${severity}: ${message}`);

describe("a server-driven module as a design", () => {
  test("has one screen per page, starting with the first", () => {
    const { screens, issues, start } = readFlow(open());
    expect(screens.map(({ id }) => id)).toEqual(["search", "results", "item", "history"]);
    expect(start).toBe("search");
    expect(issues).toEqual([]);
  });

  test("links searches, row actions and buttons to their pages, and the menu only where nothing else leads", () => {
    const { edges } = readFlow(open());
    expect([...new Set(edges.map(({ from, to, nodeName }) => `${from} > ${to}: ${nodeName}`))]).toEqual([
      "search > results: Search",
      "results > item: Open item",
      "item > history: Show history",
    ]);
  });

  test("offers the pages in the navigation whose route parameters are known", () => {
    const entries = (page: DesignNode): string[] => page.children.find(({ name }) => name === "Navigation")!.children.map(({ name }) => name);
    const [search, , item] = open().root;
    expect(entries(search)).toEqual(["Search", "Results"]);
    expect(entries(item)).toEqual(["Search", "Results", "Item", "History"]);
  });

  test("comes back unchanged, also from its .slate file", () => {
    expect(exported(open())).toEqual(sample());
    expect(exported(parseDesign(serializeDesign(open())))).toEqual(sample());
  });

  test("keeps the keys of the file that Slate does not know, and the order of all keys and messages", () => {
    const { formatVersion, schema, uischema } = sample();
    const messages = { "search.title": "Search", "item.title": "Item", another: "Another" };
    const text = JSON.stringify({ id: "items", messages, uischema, service: { version: "2.1", scopes: ["read"] }, schema, formatVersion });
    const doc = open(JSON.parse(text) as ModuleFile);
    const slate = serializeDesign(doc);
    expect(JSON.stringify(exported(doc))).toBe(text);
    expect(JSON.stringify(exported(parseDesign(slate)))).toBe(text);
    expect(serializeDesign(parseDesign(slate))).toBe(slate);

    delete doc.jsonforms!.messages;
    expect(exported(doc)).toMatchObject({ id: "items", messages: {} });
  });

  test("an empty list of messages stays, and a file with the usual keys needs no note about them", () => {
    const file = { ...sample(), messages: {} };
    expect(JSON.stringify(exported(parseDesign(serializeDesign(open(file)))))).toBe(JSON.stringify(file));
    expect(serializeDesign(open())).not.toContain("envelope");
  });

  test("keeps the format version and unknown options", () => {
    const file = sample();
    file.formatVersion = 7;
    file.uischema.options!.theme = "dark";
    expect(exported(parseDesign(serializeDesign(open(file))))).toEqual(file);
  });

  test("keeps the content of dialogs, and the detail of a table only in its options", () => {
    const doc = open();
    expect(bound(doc, "Modal").children.map(({ name }) => name)).toEqual(["Pictures", "Dialog"]);
    expect(all(doc, ({ jsonforms }) => jsonforms?.scope === "#/properties/text")).toEqual([]);
    expect(all(doc, ({ name }) => name === "Row detail")).toHaveLength(1);
  });

  test("shares a row of the grid by the widths of its layout", () => {
    const [grid] = all(open(), ({ jsonforms }) => jsonforms?.type === "AdvancedHorizontalLayout");
    const widths = grid.children.map(({ w }) => w);
    expect(new Set(widths).size).toBe(1);
    expect(widths[0] * 3).toBeLessThanOrEqual(grid.w);
    expect(widths[0] * 4).toBeGreaterThan(grid.w);
  });

  test("finds MUI icons by their component names", () => {
    expect(moduleIcon("SearchIcon", "Launch").name).toBe("baseline-search");
    expect(moduleIcon("DescriptionOutlinedIcon", "Launch").name).toBe("outline-description");
    expect(moduleIcon(undefined, "Launch").name).toBe(moduleIcon("LaunchIcon", "Search").name);
  });
});

describe("editing a module", () => {
  test("a renamed screen and a relinked button end up in the module", () => {
    const doc = open();
    doc.root[1].name = "Hits";
    bound(doc, "Button").link = { screen: "search" };
    const { elements } = exported(doc).uischema;
    expect(elements[1].label).toBe("Hits");
    expect(JSON.stringify(elements[2])).toContain('"route":"search"');
    expect(doc.root[1].jsonforms!.label).toBe("Results");
  });

  test("a changed route and label show on the canvas", () => {
    const doc = open();
    const button = bound(doc, "Button");
    button.jsonforms = { ...button.jsonforms!, label: "Back", options: { route: "results" } };
    redrawModuleElement(button, formContext(doc, button.id));
    refreshUiModule(doc);
    expect(button.name).toBe("Back");
    expect(button.link?.screen).toBe("results");
  });

  test("a new screen becomes a page with its own route", () => {
    const doc = open();
    const screen = createNode("frame", { name: "Search" });
    doc.root.push(screen);
    bindPage(doc, screen);
    refreshUiModule(doc);
    expect(exported(doc).uischema.elements.at(-1)).toEqual({
      type: "Category",
      label: "Search",
      options: { id: "search-2", route: "search-2", icon: "DescriptionOutlinedIcon" },
      elements: [],
    });
    expect(doc.root[0].children[0].children.map(({ name }) => name)).toEqual(["Search", "Results", "Search"]);
  });

  test("other screens and further states of a page stay out of the module", () => {
    const doc = open();
    doc.root.push(createNode("frame", { name: "Notes" }), { ...structuredClone(doc.root[1]), screen: { id: "results", state: "empty" } });
    expect(exported(doc)).toEqual(sample());
  });

  test("other designs are left alone", () => {
    const doc: DesignDoc = { name: "Plain", tokens: {}, root: [createNode("frame", { name: "Home" })] };
    const before = structuredClone(doc);
    adoptCanvasEdits(doc);
    refreshUiModule(doc);
    expect(doc).toEqual(before);
  });
});

describe("routes", () => {
  test("lead to a page whose parameters accept every value", () => {
    expect(leadsTo("item/{id}", "item/{number}")).toBe(true);
    expect(leadsTo("item/{id}", "item/new")).toBe(false);
    expect(leadsTo("item", "item/{id}")).toBe(false);
  });

  test("prefer the page with exactly that route", () => {
    expect(pageAt([{ route: "item/{id}" }, { route: "item/new" }], "item/new")).toEqual({ route: "item/new" });
  });
});

describe("checks of a module", () => {
  test("the sample has no issues", () => {
    expect(problems(sample())).toEqual([]);
  });

  test("find routes without a page and duplicates", () => {
    const file = sample();
    const [search, results, item] = file.uischema.elements;
    search.elements[0].options!.resultRoute = "hits";
    results.elements[0].options!.singleResultRoute = "../admin";
    item.options!.id = "results";
    expect(problems(file)).toEqual([
      "error: No page has the route hits",
      'error: "../admin" is not a route of the module',
      "error: Two pages have the id results",
    ]);
  });

  test("find columns, placeholders and links that lead nowhere", () => {
    const file = sample();
    const [, results, item] = file.uischema.elements;
    (results.elements[0].options!.columns as Array<Record<string, unknown>>)[1].accessor = "title";
    item.elements[0].text = "{item.title}";
    delete file.schema.properties.history.links;
    expect(problems(file)).toEqual([
      "error: The rows have no field title",
      "error: No resource has the field item.title",
      "error: The resource history has no link it is loaded from",
    ]);
  });

  test("say only once that a new field of a search has no scope yet", () => {
    const file = sample();
    const [form] = file.uischema.elements[0].elements;
    (form.elements as JsonFormsElement[]).push({ type: "Control", scope: "", label: "Field" });
    expect(problems(file)).toEqual(["error: Control has no scope"]);
  });

  test("agents can hand over the whole module", () => {
    expect(importForm(source)).toContain("no issues");
    expect(importForm(sample())).toContain("jf-module");
  });

  test("agents get back the whole module", () => {
    const text = exportForm(open());
    expect(JSON.parse(text.slice(text.indexOf("{\n")))).toEqual(sample());
  });
});

describe("the definition stays as its service wrote it", () => {
  /** The way a Java service writes elements: what they hold comes before their options. */
  const published = (): string =>
    JSON.stringify({
      formatVersion: 1,
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: {
          tool: {
            type: "object",
            properties: { name: { type: "string" }, amount: { type: "integer", minimum: 0 } },
            links: [{ rel: "self", href: "/api/tools/{id}" }],
          },
        },
      },
      uischema: {
        type: "Categorization",
        elements: [
          {
            type: "Category",
            label: "Tool",
            elements: [
              {
                type: "VerticalLayout",
                elements: [
                  {
                    type: "Group",
                    label: "Details",
                    elements: [
                      {
                        type: "AdvancedHorizontalLayout",
                        elements: [{ type: "Control", scope: "#/properties/tool/properties/name", label: "Name", options: { readonly: true, hideHint: true } }],
                        options: { xs: 12, sm: 6, md: 4 },
                      },
                    ],
                  },
                ],
                options: { emptyMessage: "No such tool" },
              },
            ],
            options: { id: "tool", icon: "BuildIcon", route: "tool/{id}" },
          },
        ],
        options: { variant: "navigation" },
      },
    });

  test("in the order of its keys, also from its .slate file", () => {
    const doc = open(JSON.parse(published()) as ModuleFile);
    expect(JSON.stringify(exported(doc))).toBe(published());
    expect(JSON.stringify(exported(parseDesign(serializeDesign(doc))))).toBe(published());
  });

  test("with the content of elements only the app knows", () => {
    const file = sample();
    file.uischema.elements[2].elements.push({ type: "Carousel", elements: [{ type: "Label", text: "First" }], options: { speed: 2 } });
    expect(JSON.stringify(exported(open(file)))).toBe(JSON.stringify(file));
  });
});

describe("texts of a module", () => {
  test("fit their boxes, however long they are and however many columns there are", () => {
    const file = sample();
    const [, results, item] = file.uischema.elements;
    item.label = "Measurements of the finished product";
    const { options } = results.elements[0];
    const [column] = options!.columns as Array<Record<string, unknown>>;
    for (const count of [12, 30]) {
      options!.columns = Array.from({ length: count }, (_all, index) => ({ ...column, renderer: "date", label: `Commission per storehouse ${index}` }));
      expect(designChecks(open(file)).filter(({ rule }) => rule === "text-cut")).toEqual([]);
    }
  });

  test("edited on the canvas end up in the module", () => {
    const doc = open();
    const textOf = (text: string): DesignNode => all(doc, (node) => node.type === "text" && node.text === text)[0];
    const edit = (from: string, to: string): void => {
      const node = textOf(from);
      expect(relabelElement(doc, node, to)).toBe(true);
      node.text = to;
    };
    edit("Item", "Find by");
    edit("Show history", "Changes");
    edit("{item.id} {item.name}", "{item.name}");
    edit("Created on", "Since");
    const text = JSON.stringify(exported(doc));
    for (const label of ['"label":"Find by"', '"label":"Changes"', '"text":"{item.name}"', '"label":"Since"']) expect(text).toContain(label);
    expect(relabelElement(doc, textOf("Text 1"), "Bolt")).toBe(false);
  });

  test("of a label follow its element", () => {
    const doc = open();
    const label = bound(doc, "Label");
    label.jsonforms!.text = "{item.name}";
    refreshLabelNode(label);
    expect(label.text).toBe("{item.name}");
  });
});
