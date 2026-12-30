import { describe, expect, test } from "bun:test";
import { focusRings, focusStops } from "../../src/core/checks/accessibility-preview.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";

function sample() {
  const doc = createDoc("Access");
  const screen = createNode("frame", {
    id: "home",
    name: "Home",
    w: 320,
    h: 480,
    children: [
      createNode("text", { id: "buy", name: "Buy now", x: 20, y: 20, w: 120, h: 24, text: "Buy now", link: { screen: "Cart" } }),
      createNode("frame", {
        id: "signin",
        name: "Sign in button",
        x: 20,
        y: 60,
        w: 160,
        h: 44,
        component: "button",
        fill: "#4F6BF0",
        children: [createNode("text", { id: "signin-label", name: "Label", x: 0, y: 10, w: 160, h: 20, text: "Sign in" })],
      }),
      createNode("frame", { id: "email", name: "Email field", x: 20, y: 120, w: 200, h: 40, component: "input", fill: "#FFFFFF" }),
      createNode("frame", { id: "remember", name: "Remember me", x: 20, y: 180, w: 24, h: 24, component: "checkbox", fill: "#FFFFFF" }),
      createNode("rect", { id: "hidden", name: "Hidden link", x: 20, y: 220, w: 120, h: 40, visible: false, link: { screen: "Cart" } }),
      createNode("rect", { id: "generic", name: "Rectangle 1", x: 20, y: 260, w: 120, h: 40, link: { screen: "Cart" } }),
    ],
  });
  doc.root.push(screen);
  return doc;
}

describe("accessibility preview", () => {
  test("lists interactive layers in layer order with roles, labels and issues", () => {
    const stops = focusStops(sample());
    expect(stops.map((stop) => [stop.index, stop.role, stop.label, stop.screen])).toEqual([
      [1, "link", "Buy now", "Home"],
      [2, "button", "Sign in", "Home"],
      [3, "field", "Email field", "Home"],
      [4, "control", "Remember me", "Home"],
      [5, "button", "Rectangle 1", "Home"],
    ]);
    expect(stops[0].issue).toBeUndefined();
    expect(stops[3].issue).toBeUndefined();
    expect(stops[4].issue).toContain("no visible text");
    expect(focusRings(stops).map((ring) => [ring.id, ring.index, ring.role])).toEqual([
      ["buy", 1, "link"],
      ["signin", 2, "button"],
      ["email", 3, "field"],
      ["remember", 4, "control"],
      ["generic", 5, "button"],
    ]);
  });

  test("flags links without visible text and fields with generic names", () => {
    const doc = createDoc();
    const screen = createNode("frame", { name: "Home", w: 320, h: 480 });
    screen.children.push(
      createNode("rect", { name: "Go", w: 40, h: 40, link: { screen: "Home" } }),
      createNode("frame", { name: "Input 1", w: 200, h: 40, component: "input", fill: "#FFFFFF" }),
    );
    doc.root.push(screen);
    const stops = focusStops(doc);
    expect(stops[0].issue).toContain("no visible text");
    expect(stops[1].issue).toContain("no clear label");
    expect(focusStops(createDoc())).toEqual([]);
  });
});
