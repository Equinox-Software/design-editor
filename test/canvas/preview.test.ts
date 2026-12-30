import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { parseDesign } from "../../src/core/format/parse.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { linkAt } from "../../src/canvas/preview/device-view.ts";
import { PreviewSession } from "../../src/canvas/preview/session.ts";
import { addScreen, addScreenState } from "../../src/core/flow/screens.ts";

const shop = parseDesign(await Bun.file(join(import.meta.dir, "../..", "samples", "shop-flow.slate")).text());

describe("PreviewSession", () => {
  test("starts at the start screen and walks links back", () => {
    const session = new PreviewSession();
    expect(session.frame(shop)?.name).toBe("Login");
    expect(session.go(shop, "Login", "error")).toBe(true);
    expect(session.frame(shop)?.name).toBe("Login error");
    session.go(shop, "Home");
    session.back();
    expect(session.frame(shop)?.name).toBe("Login error");
    session.restart();
    expect(session.frame(shop)?.name).toBe("Login");
    expect(session.canGoBack()).toBe(false);
  });

  test("ignores missing screens and survives an empty or replaced document", () => {
    const session = new PreviewSession();
    session.go(shop, "Home");
    expect(session.go(shop, "Nowhere")).toBe(false);
    expect(session.frame(shop)?.name).toBe("Home");
    expect(session.frame(createDoc())).toBeNull();
  });
});

test("linkAt clicks through labels but not through covering layers", () => {
  const doc = createDoc();
  doc.root.push(
    createNode("frame", {
      w: 200,
      h: 200,
      children: [
        createNode("frame", { w: 100, h: 40, link: { screen: "Home" }, children: [createNode("rect", { w: 20, h: 20 })] }),
        createNode("text", { w: 100, h: 20 }),
        createNode("rect", { x: 60, w: 40, h: 40 }),
      ],
    }),
  );
  const layout = computeLayout(doc);
  expect(linkAt(doc, layout, 30, 10)?.link).toEqual({ screen: "Home" });
  expect(linkAt(doc, layout, 10, 10)?.link).toEqual({ screen: "Home" });
  expect(linkAt(doc, layout, 80, 30)).toBeNull();
  expect(linkAt(doc, layout, 150, 150)).toBeNull();
});

test("screens and states are added without duplicates or overlap", () => {
  const doc = createDoc();
  const first = addScreen(doc)!;
  expect(first.name).toBe("Screen 1");
  expect(addScreen(doc, "Screen 1")).toBeNull();
  const state = addScreenState(doc, first.id, "error")!;
  expect(addScreenState(doc, first.id, "error")).toBeNull();
  const second = addScreen(doc, "Cart")!;
  expect(state.x).toBeGreaterThanOrEqual(first.x + first.w);
  expect(second.x).toBeGreaterThanOrEqual(state.x + state.w);
});
