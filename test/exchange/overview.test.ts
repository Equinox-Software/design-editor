import { describe, expect, test } from "bun:test";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { colorUsage, componentUsage, elementUsage, pathTo, usageSummary } from "../../src/exchange/diagrams/overview.ts";
import { resolveColor } from "../../src/core/design/tokens.ts";

function sample() {
  const title = createNode("text", { name: "Title", text: "Hello", textColor: "@ink" });
  const cover = createNode("rect", { name: "Cover", fill: "@accent" });
  const play = createNode("text", { name: "Play", text: "▶", textColor: "@ink", fill: "none" });
  const module = createNode("frame", { name: "Header", fill: "@paper", children: [title] });
  const screen = createNode("frame", {
    name: "Home",
    fill: "@paper",
    children: [cover, module, play, createNode("rect", { name: "Cover", fill: "@accent" })],
  });
  const doc = createDoc("Test");
  doc.tokens = { ink: "#111111", accent: "#ff0000", paper: "#ffffff" };
  doc.root.push(screen);
  return { doc, screen, module, title, cover, play };
}

describe("overview", () => {
  test("pathTo returns the chain from root to node", () => {
    const { doc, title } = sample();
    expect(pathTo(doc, title.id)?.map((node) => node.name)).toEqual(["Home", "Header", "Title"]);
    expect(pathTo(doc, "missing")).toBeNull();
  });

  test("colors group by reference, with screen, path and property", () => {
    const { doc, title } = sample();
    const groups = colorUsage(doc);
    expect(groups.map((group) => group.value).sort()).toEqual(["@accent", "@ink", "@paper"]);

    const ink = groups.find((group) => group.value === "@ink")!;
    expect(ink.resolved).toBe("#111111");
    expect(ink.usages).toHaveLength(2);
    const titleUsage = ink.usages.find((usage) => usage.nodeId === title.id)!;
    expect(titleUsage.screen).toBe("Home");
    expect(titleUsage.path).toEqual(["Home", "Header", "Title"]);
    expect(titleUsage.property).toBe("text");
  });

  test("elements group text by glyph and shapes by name, frames excluded", () => {
    const { doc, play } = sample();
    const groups = elementUsage(doc);
    expect(groups.map((group): string => group.type).includes("frame")).toBe(false);

    const glyph = groups.find((group) => group.key === "text:▶")!;
    expect(glyph.usages).toHaveLength(1);
    expect(glyph.usages[0].nodeId).toBe(play.id);

    const covers = groups.find((group) => group.key === "rect:Cover")!;
    expect(covers.usages).toHaveLength(2);
    expect(covers.usages[0].path).toEqual(["Home", "Cover"]);
  });

  test("the summary counts screens, color groups, components and element instances", () => {
    const { doc } = sample();
    expect(usageSummary(doc)).toEqual({ screens: 1, colors: 3, components: 1, elements: 4 });
  });

  test("components group controls by MUI renderer and frames as modules", () => {
    const doc = createDoc("Components");
    doc.tokens = { ink: "#111111" };
    doc.jsonforms = {
      dataSchema: { type: "object", properties: { city: { type: "string", enum: ["Lindau", "Bregenz"] } } },
    };
    const city = createNode("frame", { name: "City", jsonforms: { type: "Control", scope: "#/properties/city" } });
    const caption = createNode("text", { name: "Caption", text: "Filters", jsonforms: { type: "Label", text: "Filters" } });
    const filters = createNode("frame", { name: "Filters", children: [city] });
    const search = createNode("frame", { name: "Search", children: [filters, caption] });
    const card = createNode("frame", { name: "Card" });
    const detail = createNode("frame", { name: "Detail", children: [createNode("frame", { name: "Card" })] });
    doc.root.push(search, detail, card);

    const groups = componentUsage(doc);
    // The enum schema makes the control a select.
    const select = groups.find((group) => group.name === "MuiSelect")!;
    expect(select.kind).toBe("mui");
    expect(select.usages).toHaveLength(1);
    expect(select.usages[0].screen).toBe("Search");
    expect(select.usages[0].path).toEqual(["Search", "Filters", "City"]);

    // Root frames are screens, not modules; nested frames group by name.
    expect(groups.some((group) => group.name === "Search")).toBe(false);
    const cards = groups.find((group) => group.name === "Card" && group.kind === "module")!;
    expect(cards.usages.map((usage) => usage.path)).toEqual([["Detail", "Card"]]);
    expect(groups.find((group) => group.name === "Filters")?.usages[0].path).toEqual(["Search", "Filters"]);
  });

  test("token chains resolve, cycles and missing tokens are magenta", () => {
    const doc = createDoc("Tokens");
    doc.tokens = { base: "#123456", alias: "@base", loopA: "@loopB", loopB: "@loopA" };
    expect(resolveColor(doc, "@alias")).toBe("#123456");
    expect(resolveColor(doc, "@loopA")).toBe("#FF00AA");
    expect(resolveColor(doc, "@missing")).toBe("#FF00AA");
    expect(resolveColor(doc, "#abcdef")).toBe("#abcdef");
  });
});

describe("icon layers", () => {
  test("count as elements and their color as text color", () => {
    const doc = createDoc("Icons");
    doc.tokens = { ink: "#111111" };
    const icon = createNode("icon", { name: "Home", icon: { set: "ic", name: "baseline-home" }, textColor: "@ink", fill: "none" });
    doc.root.push(icon);

    const colors = colorUsage(doc);
    expect(colors).toHaveLength(1);
    expect(colors[0].value).toBe("@ink");
    expect(colors[0].usages[0]).toMatchObject({ nodeId: icon.id, property: "text" });

    const elements = elementUsage(doc);
    expect(elements[0]).toMatchObject({ type: "icon", label: "Home" });
  });
});
