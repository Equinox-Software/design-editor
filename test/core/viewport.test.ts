import { describe, expect, test } from "bun:test";
import { createNode, type DesignNode } from "../../src/core/design/model.ts";
import { deviceOf, fitScreen, resizeNode, viewports } from "../../src/core/geometry/viewport.ts";
import { childPositions } from "../../src/core/geometry/stack-layout.ts";
import { brokenLayers } from "../../src/core/geometry/width-fits.ts";

const preset = (id: string) => viewports().find((entry) => entry.id === id)!;
const screen = (children: DesignNode[] = [], partial: Partial<DesignNode> = {}) =>
  createNode("frame", { name: "Home", x: 500, y: 90, w: 320, h: 480, children, ...partial });
const wideScreen = (children: DesignNode[]) => screen(children, { w: 1440, h: 900 });

function find(root: DesignNode, name: string): DesignNode {
  const search = (nodes: DesignNode[]): DesignNode | undefined => {
    for (const node of nodes) {
      const hit = node.name === name ? node : search(node.children);
      if (hit) return hit;
    }
  };
  const node = search(root.children);
  if (!node) throw new Error(`no layer ${name}`);
  return node;
}

describe("inferred rules", () => {
  test("the design viewport keeps the drawn size", () => {
    expect(fitScreen(screen(), preset("design"))).toMatchObject({ x: 0, y: 0, w: 320, h: 480, radius: 12 });
  });

  test("stretches, centers and pins layers by where they sit", () => {
    const wide = createNode("rect", { x: 24, y: 10, w: 272, h: 40 });
    const centered = createNode("rect", { x: 140, y: 60, w: 40, h: 40 });
    const right = createNode("icon", { x: 280, y: 110 });
    const left = createNode("icon", { x: 10, y: 110 });
    const source = screen([wide, centered, right, left]);
    const children = fitScreen(source, preset("phone")).children;
    expect(children[0]).toMatchObject({ x: 24, w: 342 });
    expect(children[1]).toMatchObject({ x: 175, w: 40 });
    expect(children[2]).toMatchObject({ x: 350, w: 24 });
    expect(children[3]).toMatchObject({ x: 10, w: 24 });
    expect(source.children[0].w).toBe(272);
  });

  test("bottom bars move down, full-height columns grow", () => {
    const bar = createNode("rect", { x: 0, y: 430, w: 320, h: 50 });
    const side = createNode("rect", { x: 0, y: 0, w: 60, h: 480 });
    const children = fitScreen(screen([bar, side]), preset("phone")).children;
    expect(children[0]).toMatchObject({ y: 794, h: 50 });
    expect(children[1]).toMatchObject({ y: 0, h: 844 });
  });
});

describe("explicit rules", () => {
  test("win over the inferred ones", () => {
    const wide = createNode("rect", { x: 24, y: 10, w: 272, h: 40, resize: { x: "left" } });
    const button = createNode("rect", { x: 24, y: 400, w: 60, h: 40, resize: { x: "right", y: "bottom" } });
    const children = fitScreen(screen([wide, button]), preset("phone")).children;
    expect(children[0]).toMatchObject({ x: 24, w: 272 });
    expect(children[1]).toMatchObject({ x: 94, y: 764 });
  });

  test("a hidden sidebar gives its space to the content", () => {
    const side = createNode("frame", { name: "Side", w: 240, h: 900, hideOn: ["phone"] });
    const onSide = createNode("text", { name: "Menu", x: 20, y: 20, w: 100 });
    const main = createNode("frame", { name: "Main", x: 240, w: 1200, h: 900 });
    const phone = fitScreen(wideScreen([side, main, onSide]), preset("phone"));
    expect(find(phone, "Side").visible).toBe(false);
    expect(find(phone, "Main")).toMatchObject({ x: 0, w: 390 });
    expect(find(phone, "Side").children.map((child) => child.name)).toEqual(["Menu"]);
    expect(find(fitScreen(wideScreen([side, main]), preset("tablet")), "Side").visible).toBe(true);
  });
});

describe("content that needs more room", () => {
  test("cards side by side wrap and push what is below them", () => {
    const cards = [0, 1, 2].map((index) => createNode("rect", { name: `Card ${index}`, x: 40 + index * 460, y: 100, w: 440, h: 200 }));
    const footer = createNode("text", { name: "Footer", x: 40, y: 340, w: 1360, h: 30, text: "Footer" });
    const phone = fitScreen(wideScreen([...cards, footer]), preset("phone"));
    expect(cards.map((card) => find(phone, card.name))).toMatchObject([
      { x: 40, y: 100, w: 310 },
      { x: 40, y: 320, w: 310 },
      { x: 40, y: 540, w: 310 },
    ]);
    expect(find(phone, "Footer").y).toBe(780);
    const tablet = fitScreen(wideScreen(cards), preset("tablet"));
    expect(cards.map((card) => find(tablet, card.name).y)).toEqual([100, 100, 100]);
  });

  test("wrapped text grows its card and pushes the next layer", () => {
    const card = createNode("frame", { name: "Card", x: 40, y: 40, w: 1360, h: 60 });
    const label = createNode("text", { name: "Label", x: 60, y: 60, w: 1320, h: 20, text: "word ".repeat(40).trim() });
    const next = createNode("rect", { name: "Next", x: 40, y: 120, w: 1360, h: 40 });
    const phone = fitScreen(wideScreen([card, label, next]), preset("phone"));
    const grown = find(phone, "Card");
    expect(find(grown, "Label").h).toBeGreaterThan(60);
    expect(grown.h).toBe(find(grown, "Label").h + 40);
    expect(find(phone, "Next").y).toBe(40 + grown.h + 20);
  });

  test("a layer that no longer fits moves in, below what it would cover", () => {
    const title = createNode("text", { name: "Title", x: 40, y: 20, w: 300, h: 30, text: "Orders" });
    const action = createNode("rect", { name: "Action", x: 600, y: 20, w: 200, h: 40 });
    const source = wideScreen([title, action]);
    const phone = fitScreen(source, preset("phone"));
    expect(find(phone, "Action")).toMatchObject({ x: 174, y: 58 });
    expect(brokenLayers(source, phone)).toEqual([]);
  });

  test("the screen grows with its content and is not taller than needed", () => {
    const cards = [0, 1].map((index) => createNode("rect", { x: 20 + index * 700, y: 20, w: 680, h: 840 }));
    const source = wideScreen(cards);
    expect(fitScreen(source, preset("phone")).h).toBe(20 + 840 * 2 + 20 + 24);
    expect(fitScreen(source, preset("desktop"))).toMatchObject({ w: 1440, h: 900 });
  });
});

describe("stacks", () => {
  const row = (widths: number[], partial: Partial<DesignNode> = {}) =>
    createNode("frame", {
      w: sum(widths) + 10 * (widths.length - 1),
      h: 40,
      stack: { dir: "row", gap: 10, pad: 0 },
      children: widths.map((w) => createNode("rect", { w, h: 40 })),
      ...partial,
    });
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

  test("a filled row shares the new width", () => {
    expect(resizeNode(row([100, 100]), 410, 40).children.map((child) => child.w)).toEqual([200, 200]);
  });

  test("a row that gets too tight wraps and grows", () => {
    const narrow = resizeNode(row([200, 200, 200]), 300, 140, "phone");
    expect(narrow.children.map((child) => child.w)).toEqual([300, 300, 300]);
    expect([...childPositions(narrow).values()]).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 50 },
      { x: 0, y: 100 },
    ]);
  });

  test("a full-height sidebar takes only its content's height once it is above the page", () => {
    const sidebar = createNode("frame", { name: "Sidebar", w: 200, h: 400, children: [createNode("rect", { name: "Entry", w: 180, h: 30 })] });
    const page = createNode("frame", { name: "Page", w: 520, h: 400 });
    const body = createNode("frame", { w: 720, h: 400, stack: { dir: "row", gap: 0, pad: 0 }, children: [sidebar, page] });
    expect(find(resizeNode(body, 390, 400, "phone"), "Sidebar").h).toBe(54);
    expect(find(resizeNode(body, 820, 400, "tablet"), "Sidebar").h).toBe(400);
  });

  test("the main part of a filled column takes the extra height", () => {
    const bar = createNode("frame", { name: "Bar", w: 720, h: 48 });
    const body = createNode("frame", { name: "Body", w: 720, h: 432 });
    const app = screen([bar, body], { w: 720, h: 480, stack: { dir: "column", gap: 0, pad: 0 } });
    const fitted = fitScreen(app, preset("tablet"));
    expect([find(fitted, "Bar").h, find(fitted, "Body").h]).toEqual([48, 1132]);
  });

  test("an explicit wrap also applies on the canvas", () => {
    const wrapped = row([60, 60, 60], { w: 140, stack: { dir: "row", gap: 10, pad: 0, wrap: true } });
    expect([...childPositions(wrapped).values()]).toEqual([
      { x: 0, y: 0 },
      { x: 70, y: 0 },
      { x: 0, y: 50 },
    ]);
  });
});

test("reports only layers that stop fitting", () => {
  const huge = createNode("ellipse", { name: "Huge", x: 100, y: 0, w: 700, h: 700 });
  const bleed = createNode("rect", { name: "Bleed", x: -50, y: 720, w: 100 });
  const source = wideScreen([huge, bleed]);
  expect(brokenLayers(source, fitScreen(source, preset("phone")))).toEqual(["Huge"]);
  expect(brokenLayers(source, fitScreen(source, preset("design")))).toEqual([]);
});

test("widths map to devices", () => {
  expect([390, 820, 1440].map(deviceOf)).toEqual(["phone", "tablet", "desktop"]);
});
