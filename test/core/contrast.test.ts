import { describe, expect, test } from "bun:test";
import { designChecks } from "../../src/core/checks/checks.ts";
import { contrastRatio, readableColors, readableShade, readableToken } from "../../src/core/checks/contrast.ts";
import { createDoc, createNode, type DesignDoc, type DesignNode } from "../../src/core/design/model.ts";
import { applyCheckFix, type CheckFix } from "../../src/core/checks/check-fix.ts";
import type { CheckFinding } from "../../src/core/checks/findings.ts";

const text = (name: string, y: number, textColor: string): DesignNode => createNode("text", { name, x: 20, y, w: 200, h: 24, text: name, textColor });

function screen(tokens: Record<string, string>, fill: string, ...children: DesignNode[]): DesignDoc {
  const doc = createDoc();
  doc.tokens = tokens;
  doc.root.push(createNode("frame", { name: "Home", w: 320, h: 480, fill, children }));
  return doc;
}
const contrastOf = (doc: DesignDoc): CheckFinding[] => designChecks(doc).filter(({ kind }) => kind === "Contrast");
const kinds = (fixes: CheckFix[] = []): string[] => fixes.map(({ kind }) => kind);

describe("readable colors", () => {
  test("the closest shade keeps the hue and is only just readable", () => {
    const shade = readableShade("#e06060", "#ffffff", 4.5);
    const ratio = contrastRatio(shade, "#ffffff")!;
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(ratio).toBeLessThan(5);
    expect(Number.parseInt(shade.slice(1, 3), 16)).toBeGreaterThan(Number.parseInt(shade.slice(3, 5), 16));
  });

  test("a token wins over a shade when it looks nearly the same", () => {
    expect(readableColors("#999999", "#ffffff", 4.5, { ink: "#111111", soft: "#6b6b6b", mist: "#eeeeee" })[0]).toBe("@soft");
    expect(readableColors("#999999", "#ffffff", 4.5, { ink: "#111111" })).toEqual([expect.stringMatching(/^#/), "@ink"]);
  });

  test("a token changes only as far as nothing else gets unreadable", () => {
    const colors: Record<string, string> = { "@muted": "#8a8a8a", "@dark": "#111111" };
    const resolve = (value: string): string => colors[value] ?? value;
    const onWhite = { color: "@muted", backdrop: "#ffffff", needed: 4.5 };
    const onDark = { color: "@muted", backdrop: "@dark", needed: 4.5 };
    expect(readableToken("muted", [onWhite], resolve)?.fixed.has(onWhite)).toBe(true);
    const both = readableToken("muted", [onWhite, onDark], resolve);
    if (both) expect(contrastRatio(both.color, "#111111")).toBeGreaterThanOrEqual(4.5);
    expect(readableToken("muted", [{ ...onWhite, backdrop: "#000000" }], resolve)).toBeNull();
  });
});

describe("contrast recommendations", () => {
  test("one change of a token repairs every text that uses it", () => {
    const doc = screen({ muted: "#8a8a8a" }, "#ffffff", text("One", 20, "@muted"), text("Two", 60, "@muted"));
    const [first, second] = contrastOf(doc);
    expect(second).toBeDefined();
    const token = first.alternatives?.find((fix) => fix.kind === "token-color");
    expect(token).toMatchObject({ token: "muted", layers: 2 });
    expect(applyCheckFix(doc, first.nodeId!, token!)).toBe(true);
    expect(contrastOf(doc)).toEqual([]);
    expect(doc.root[0].children.map(({ textColor }) => textColor)).toEqual(["@muted", "@muted"]);
  });

  test("white text on a color keeps its white, the color behind it gets darker", () => {
    const button = createNode("rect", { name: "Buy", x: 20, y: 20, w: 200, h: 40, fill: "#5270f2" });
    const doc = screen({}, "#ffffff", button, text("Buy now", 28, "#ffffff"));
    const [finding] = contrastOf(doc);
    expect(finding.fix).toMatchObject({ kind: "backdrop-color", layerId: button.id });
    expect(kinds(finding.alternatives)).toContain("text-color");
    expect(applyCheckFix(doc, finding.nodeId!, finding.fix!)).toBe(true);
    expect(contrastOf(doc)).toEqual([]);
  });
});

describe("other recommendations", () => {
  const fixesOf = (...children: DesignNode[]): Array<CheckFix | undefined> => designChecks(screen({}, "#ffffff", ...children)).map(({ fix }) => fix);

  test("a layer cut off by its frame can be moved inside", () => {
    const doc = screen({}, "#ffffff", createNode("rect", { name: "Out", x: 300, y: -10, w: 60, h: 20 }));
    const [finding] = designChecks(doc);
    expect(finding).toMatchObject({ rule: "layer-cut", fix: { kind: "move", x: 260, y: 0 } });
    applyCheckFix(doc, finding.nodeId!, finding.fix!);
    expect(designChecks(doc).filter(({ kind }) => kind === "Layout")).toEqual([]);
    expect(fixesOf(createNode("rect", { name: "Wide", x: -10, y: 0, w: 600, h: 20 }))[0]).toBeUndefined();
  });

  test("names come from what a link opens and what a file is called", () => {
    const place = { x: 20, y: 20, w: 40, h: 40 };
    const nameFor = (node: DesignNode): unknown => designChecks(screen({}, "#ffffff", node)).find(({ kind }) => kind === "Accessibility")?.fix;
    expect(nameFor(createNode("rect", { ...place, name: "Rectangle 3", link: { screen: "Cart" } }))).toMatchObject({ kind: "rename", name: "Open Cart" });
    expect(nameFor(createNode("image", { ...place, name: "oak-table_2.png", image: "photo" }))).toMatchObject({ name: "Oak table" });
    expect(nameFor(createNode("image", { ...place, name: "IMG_1.png", image: "photo" }))).toBeUndefined();
  });
});
