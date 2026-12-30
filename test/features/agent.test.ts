import { describe, expect, test } from "bun:test";
import { runAgent } from "../../src/features/agent/agent.ts";
import type { DesignDoc } from "../../src/core/design/model.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { findNode } from "../../src/core/design/tree.ts";

/** frame1 (100,100 300x200) containing rect1 (20,20 100x60), plus text1 (500,180 120x32). */
function sampleDoc(): DesignDoc {
  const doc = createDoc("Sample");
  doc.tokens.primary = "#3366FF";
  const frame = createNode("frame", { id: "frame1", name: "Panel", x: 100, y: 100, w: 300, h: 200 });
  frame.children.push(createNode("rect", { id: "rect1", name: "Box", x: 20, y: 20, w: 100, h: 60, radius: 4 }));
  doc.root.push(frame);
  doc.root.push(createNode("text", { id: "text1", name: "Hello", x: 500, y: 180, w: 120, h: 32, text: "Hello" }));
  return doc;
}

describe("create", () => {
  test("adds a button with a centered white label", () => {
    const doc = sampleDoc();
    const result = runAgent("add a button", doc, []);
    expect(result.doc).not.toBe(doc);
    expect(result.doc.root).toHaveLength(3);
    expect(result.changedIds).toHaveLength(1);
    const button = findNode(result.doc.root, result.changedIds[0])!;
    expect(button.type).toBe("rect");
    expect(button.w).toBe(160);
    expect(button.h).toBe(48);
    expect(button.radius).toBe(10);
    // Offset from the last root node (text1 at 500,180).
    expect(button.x).toBe(540);
    expect(button.y).toBe(220);
    expect(button.children).toHaveLength(1);
    const label = button.children[0];
    expect(label.type).toBe("text");
    expect(label.text).toBe("Button");
    expect(label.textColor).toBe("#FFFFFF");
    expect(label.align).toBe("center");
    expect(button.x + label.x + label.w / 2).toBe(button.x + button.w / 2);
    expect(label.y + label.h / 2).toBe(button.h / 2);
    // Input untouched.
    expect(doc.root).toHaveLength(2);
  });

  test("places the first layer at 80,80", () => {
    const doc = createDoc();
    const result = runAgent("add a button", doc, []);
    const node = findNode(result.doc.root, result.changedIds[0])!;
    expect(node.x).toBe(80);
    expect(node.y).toBe(80);
  });

  test("adds a card with a title and body text", () => {
    const result = runAgent("add a card", createDoc(), []);
    const card = findNode(result.doc.root, result.changedIds[0])!;
    expect(card.type).toBe("frame");
    expect(card.w).toBe(320);
    expect(card.h).toBe(200);
    expect(card.radius).toBe(16);
    expect(card.fill).toBe("#FFFFFF");
    expect(card.children.map((child) => child.type)).toEqual(["text", "text"]);
    expect(card.children[0].text).toBe("Card title");
    expect(card.children[1].text.length).toBeGreaterThan(0);
  });

  test("adds a title and a text phrase", () => {
    const doc = createDoc();
    const title = runAgent("add a title", doc, []);
    expect(findNode(title.doc.root, title.changedIds[0])!.text).toBe("Title");
    const phrase = runAgent("add text Hello world", doc, []);
    expect(findNode(phrase.doc.root, phrase.changedIds[0])!.text).toBe("Hello world");
    // The command is case-insensitive but the phrase keeps its casing.
    const mixed = runAgent("Add Text Mixed Case", doc, []);
    expect(findNode(mixed.doc.root, mixed.changedIds[0])!.text).toBe("Mixed Case");
    // Filler words are dropped.
    const layer = runAgent("add a text layer", doc, []);
    expect(findNode(layer.doc.root, layer.changedIds[0])!.text).toBe("Text");
  });

  test("is case-insensitive", () => {
    const result = runAgent("ADD A BUTTON", sampleDoc(), []);
    expect(result.doc.root).toHaveLength(3);
    expect(result.reply).toBe("Added a button to the canvas.");
  });
});

describe("delete", () => {
  test("removes selected nodes with their subtree", () => {
    const doc = sampleDoc();
    const result = runAgent("delete", doc, ["frame1"]);
    expect(result.doc.root).toHaveLength(1);
    expect(result.doc.root[0].id).toBe("text1");
    expect(result.changedIds).toEqual([]);
    expect(doc.root).toHaveLength(2);
  });

  test("removes a nested node and keeps its parent", () => {
    const result = runAgent("remove", sampleDoc(), ["rect1"]);
    expect(findNode(result.doc.root, "rect1")).toBeNull();
    expect(findNode(result.doc.root, "frame1")).not.toBeNull();
  });

  test("asks for a selection first", () => {
    const doc = sampleDoc();
    const result = runAgent("delete", doc, []);
    expect(result.reply).toBe("Select something first.");
    expect(result.changedIds).toEqual([]);
    expect(result.doc).toBe(doc);
  });
});

describe("duplicate", () => {
  test("clones each selected node right after the original", () => {
    const doc = sampleDoc();
    const result = runAgent("duplicate", doc, ["rect1"]);
    const frame = findNode(result.doc.root, "frame1")!;
    expect(frame.children).toHaveLength(2);
    expect(frame.children[0].id).toBe("rect1");
    const copy = frame.children[1];
    expect(copy.id).toBe(result.changedIds[0]);
    expect(copy.id).not.toBe("rect1");
    expect(copy.x).toBe(36);
    expect(copy.y).toBe(36);
    // Nested nodes stay nested, the root is unchanged in size.
    expect(result.doc.root).toHaveLength(2);
  });

  test("supports the copy alias and multiple ids", () => {
    const result = runAgent("copy", sampleDoc(), ["frame1", "text1"]);
    expect(result.changedIds).toHaveLength(2);
    for (const id of result.changedIds) expect(findNode(result.doc.root, id)).not.toBeNull();
  });

  test("asks for a selection first", () => {
    const doc = sampleDoc();
    expect(runAgent("duplicate", doc, []).doc).toBe(doc);
  });
});

describe("variants", () => {
  test("lays out n copies in a row with a 24px gap", () => {
    const doc = sampleDoc();
    const result = runAgent("3 variants", doc, ["text1"]);
    expect(result.changedIds).toHaveLength(3);
    expect(result.reply).toBe("Created 3 variants.");
    expect(result.doc.root.map((node) => node.id)).toEqual(["frame1", "text1", ...result.changedIds]);
    const xs = result.changedIds.map((id) => findNode(result.doc.root, id)!.x);
    // 500 + 120 + 24, then each copy is 120 wide.
    expect(xs).toEqual([644, 788, 932]);
    for (const id of result.changedIds) expect(findNode(result.doc.root, id)!.y).toBe(180);
  });

  test("defaults to three variants", () => {
    const result = runAgent("variants", sampleDoc(), ["text1"]);
    expect(result.changedIds).toHaveLength(3);
    expect(result.reply).toBe("Created 3 variants.");
  });

  test("asks for a selection first", () => {
    const doc = sampleDoc();
    expect(runAgent("variants", doc, []).doc).toBe(doc);
  });
});

describe("style", () => {
  test("sets radius, fill, opacity and name on the selection", () => {
    const doc = sampleDoc();
    const radius = runAgent("radius to 12", doc, ["rect1"]);
    expect(findNode(radius.doc.root, "rect1")!.radius).toBe(12);

    const round = runAgent("round 20", doc, ["rect1"]);
    expect(findNode(round.doc.root, "rect1")!.radius).toBe(20);

    const fill = runAgent("fill to #FF0000", doc, ["rect1"]);
    expect(findNode(fill.doc.root, "rect1")!.fill).toBe("#FF0000");

    const token = runAgent("fill @primary", doc, ["rect1"]);
    expect(findNode(token.doc.root, "rect1")!.fill).toBe("@primary");

    const background = runAgent("background #00FF00", doc, ["rect1"]);
    expect(findNode(background.doc.root, "rect1")!.fill).toBe("#00FF00");

    const opacity = runAgent("opacity 0.5", doc, ["rect1"]);
    expect(findNode(opacity.doc.root, "rect1")!.opacity).toBe(0.5);

    const rename = runAgent("rename Hero", doc, ["rect1"]);
    expect(findNode(rename.doc.root, "rect1")!.name).toBe("Hero");
  });

  test("applies to every selected layer and reports them", () => {
    const result = runAgent("radius to 12", sampleDoc(), ["frame1", "rect1"]);
    expect(result.reply).toBe("Rounded 2 layers to 12.");
    expect(result.changedIds).toEqual(["frame1", "rect1"]);
    expect(findNode(result.doc.root, "rect1")!.radius).toBe(12);
  });

  test("requires a selection", () => {
    const doc = sampleDoc();
    for (const prompt of ["radius to 12", "fill to #FFFFFF", "opacity 0.5", "rename Hero"]) {
      const result = runAgent(prompt, doc, []);
      expect(result.reply).toBe("Select something first.");
      expect(result.doc).toBe(doc);
      expect(result.changedIds).toEqual([]);
    }
  });
});

describe("stack", () => {
  test("wraps the selection in a column frame sized to its children", () => {
    const doc = sampleDoc();
    const result = runAgent("stack selection column gap 12 pad 16", doc, ["frame1", "text1"]);
    expect(result.doc.root).toHaveLength(1);
    const frame = result.doc.root[0];
    expect(frame.id).toBe(result.changedIds[0]);
    expect(frame.stack).toEqual({ dir: "column", gap: 12, pad: 16 });
    expect(frame.x).toBe(84); // min x - pad
    expect(frame.y).toBe(84);
    expect(frame.w).toBe(332); // 300 + 2 * 16
    expect(frame.h).toBe(276); // 200 + 32 + 12 + 2 * 16
    expect(frame.children.map((node) => node.id)).toEqual(["frame1", "text1"]);
    expect(frame.children[0].x).toBe(16);
    expect(frame.children[0].y).toBe(16);
    expect(frame.children[1].x).toBe(16);
    expect(frame.children[1].y).toBe(228); // 16 + 200 + 12
  });

  test("supports rows and custom gap/pad", () => {
    const result = runAgent("stack row gap 8 pad 4", sampleDoc(), ["frame1", "text1"]);
    const frame = result.doc.root[0];
    expect(frame.stack).toEqual({ dir: "row", gap: 8, pad: 4 });
    expect(frame.w).toBe(436); // 300 + 120 + 8 + 2 * 4
    expect(frame.h).toBe(208); // 200 + 2 * 4
    expect(frame.children[1].x).toBe(312); // 4 + 300 + 8
  });

  test("needs top-level layers", () => {
    const doc = sampleDoc();
    const nested = runAgent("stack column", doc, ["rect1"]);
    expect(nested.doc).toBe(doc);
    expect(nested.changedIds).toEqual([]);
    const empty = runAgent("stack column", doc, []);
    expect(empty.reply).toBe("Select something first.");
  });
});

describe("align", () => {
  test("aligns a multi-selection horizontally", () => {
    const doc = sampleDoc();
    const left = runAgent("align left", doc, ["frame1", "text1"]);
    expect(findNode(left.doc.root, "frame1")!.x).toBe(100);
    expect(findNode(left.doc.root, "text1")!.x).toBe(100);

    const right = runAgent("align right", doc, ["frame1", "text1"]);
    // maxX = max(100 + 300, 500 + 120) = 620.
    expect(findNode(right.doc.root, "frame1")!.x).toBe(320);
    expect(findNode(right.doc.root, "text1")!.x).toBe(500);

    const center = runAgent("align center", doc, ["frame1", "text1"]);
    // center = (100 + 620) / 2 = 360.
    expect(findNode(center.doc.root, "frame1")!.x).toBe(210);
    expect(findNode(center.doc.root, "text1")!.x).toBe(300);
  });

  test("aligns a multi-selection vertically", () => {
    const doc = sampleDoc();
    const bottom = runAgent("align bottom", doc, ["frame1", "text1"]);
    // maxY = max(100 + 200, 180 + 32) = 300.
    expect(findNode(bottom.doc.root, "frame1")!.y).toBe(100);
    expect(findNode(bottom.doc.root, "text1")!.y).toBe(268);

    const middle = runAgent("align middle", doc, ["frame1", "text1"]);
    // centerY = (100 + 300) / 2 = 200.
    expect(findNode(middle.doc.root, "frame1")!.y).toBe(100);
    expect(findNode(middle.doc.root, "text1")!.y).toBe(184);
  });

  test("needs at least two layers", () => {
    const doc = sampleDoc();
    const single = runAgent("align left", doc, ["text1"]);
    expect(single.doc).toBe(doc);
    expect(single.reply).toBe("Select at least two layers to align.");
    const empty = runAgent("align left", doc, []);
    expect(empty.reply).toBe("Select something first.");
  });
});

describe("resize", () => {
  test("grows width and height of the selection", () => {
    const doc = sampleDoc();
    const wider = runAgent("make wider by 40", doc, ["rect1"]);
    expect(findNode(wider.doc.root, "rect1")!.w).toBe(140);
    const taller = runAgent("make taller by 20", doc, ["rect1"]);
    expect(findNode(taller.doc.root, "rect1")!.h).toBe(80);
  });

  test("requires a selection", () => {
    const doc = sampleDoc();
    const result = runAgent("make wider by 40", doc, []);
    expect(result.doc).toBe(doc);
    expect(result.reply).toBe("Select something first.");
  });
});

describe("fallback", () => {
  test("returns help without changing the document", () => {
    const doc = sampleDoc();
    const result = runAgent("paint it pink", doc, []);
    expect(result.doc).toBe(doc);
    expect(result.changedIds).toEqual([]);
    expect(result.reply).toContain("add a button");
  });

  test("empty prompt returns help", () => {
    const doc = sampleDoc();
    const result = runAgent("   ", doc, []);
    expect(result.doc).toBe(doc);
    expect(result.changedIds).toEqual([]);
  });
});

describe("contract", () => {
  test("never mutates the input document", () => {
    const doc = sampleDoc();
    const before = JSON.stringify(doc);
    const commands: Array<[string, string[]]> = [
      ["add a button", []],
      ["add a card", []],
      ["add text Hi", []],
      ["delete", ["rect1"]],
      ["duplicate", ["text1"]],
      ["3 variants", ["text1"]],
      ["radius to 12", ["rect1"]],
      ["fill to #123456", ["rect1"]],
      ["opacity 0.25", ["rect1"]],
      ["rename Hero", ["rect1"]],
      ["stack column gap 4 pad 8", ["frame1", "text1"]],
      ["align left", ["frame1", "text1"]],
      ["make wider by 10", ["rect1"]],
    ];
    for (const [prompt, selection] of commands) {
      const result = runAgent(prompt, doc, selection);
      expect(result.doc).not.toBe(doc);
    }
    expect(JSON.stringify(doc)).toBe(before);
  });

  test("changedIds always reference nodes in the returned document", () => {
    const doc = sampleDoc();
    const commands: Array<[string, string[]]> = [
      ["add a card", []],
      ["duplicate", ["rect1"]],
      ["variants", ["text1"]],
      ["radius to 8", ["rect1"]],
      ["fill to #ABCDEF", ["frame1"]],
      ["stack row", ["frame1", "text1"]],
      ["align top", ["frame1", "text1"]],
      ["make taller by 5", ["text1"]],
    ];
    for (const [prompt, selection] of commands) {
      const result = runAgent(prompt, doc, selection);
      expect(result.changedIds.length).toBeGreaterThan(0);
      for (const id of result.changedIds) expect(findNode(result.doc.root, id)).not.toBeNull();
    }
  });
});

describe("screens", () => {
  function flowDoc(): DesignDoc {
    const doc = createDoc("Flow");
    const login = createNode("frame", { id: "login", name: "Login", x: 0, y: 0, w: 320, h: 480 });
    login.children.push(createNode("rect", { id: "button", name: "Sign in" }));
    doc.root.push(login);
    return doc;
  }

  test("new screen adds a root frame to the right", () => {
    const result = runAgent("new screen Checkout", flowDoc(), []);
    const created = findNode(result.doc.root, result.changedIds[0])!;
    expect(created.type).toBe("frame");
    expect(created.name).toBe("Checkout");
    expect([created.x, created.y]).toEqual([360, 0]);
  });

  test("link to wires the selection, with an optional state", () => {
    const result = runAgent("link to Home state loading", flowDoc(), ["button"]);
    expect(findNode(result.doc.root, "button")!.link).toEqual({ screen: "Home", state: "loading" });
  });

  test("link without a target asks for one", () => {
    const result = runAgent("link to", flowDoc(), ["button"]);
    expect(result.changedIds).toEqual([]);
  });

  test("state sets the state of the selected root frame", () => {
    const result = runAgent("state empty", flowDoc(), ["login"]);
    expect(result.doc.root[0].screen).toEqual({ id: "Login", state: "empty" });
  });

  test("state needs a root frame", () => {
    const result = runAgent("state empty", flowDoc(), ["button"]);
    expect(result.doc.root[0].screen).toBeUndefined();
  });

  test("add state duplicates the screen as a variant with fresh ids", () => {
    const doc = flowDoc();
    const result = runAgent("add state error", doc, ["login"]);
    const copy = findNode(result.doc.root, result.changedIds[0])!;
    expect(copy.screen).toEqual({ id: "Login", state: "error" });
    expect(copy.name).toBe("Login (error)");
    expect(copy.x).toBe(320 + 24);
    expect(copy.children[0].id).not.toBe(doc.root[0].children[0].id);
  });

  test("an existing state is not duplicated again", () => {
    const doc = flowDoc();
    doc.root[0].screen = { id: "Login", state: "error" };
    const result = runAgent("add state error", doc, ["login"]);
    expect(result.changedIds).toEqual([]);
  });

  test("start screen marks the entry point", () => {
    const result = runAgent("start screen", flowDoc(), ["login"]);
    expect(result.doc.root[0].screen?.start).toBe(true);
  });
});

describe("icons", () => {
  function iconDoc(): DesignDoc {
    const doc = createDoc("Icons");
    doc.root.push(createNode("rect", { id: "button", name: "Button", w: 40, h: 40 }));
    return doc;
  }

  test("add icon creates an icon layer with the parsed reference", () => {
    const result = runAgent("add icon Home outlined", iconDoc(), []);
    const created = findNode(result.doc.root, result.changedIds[0])!;
    expect(created.type).toBe("icon");
    expect(created.icon).toEqual({ set: "ic", name: "outline-home" });
    expect(created.name).toBe("Home");
    expect(result.reply).toContain("Home");
  });

  test("add icon understands iconify ids", () => {
    const result = runAgent("add icon mdi:cart", iconDoc(), []);
    const created = findNode(result.doc.root, result.changedIds[0])!;
    expect(created.icon).toEqual({ set: "mdi", name: "cart" });
    expect(created.name).toBe("mdi:cart");
  });

  test("add icon without a name uses a star", () => {
    const result = runAgent("add icon", iconDoc(), []);
    expect(findNode(result.doc.root, result.changedIds[0])!.icon).toEqual({ set: "ic", name: "baseline-star" });
  });

  test("icon sets the icon on the selection", () => {
    const result = runAgent("icon mui Favorite filled", iconDoc(), ["button"]);
    expect(findNode(result.doc.root, "button")!.icon).toEqual({ set: "ic", name: "baseline-favorite" });
    expect(findNode(result.doc.root, "button")!.name).toBe("Favorite");
  });

  test("icon asks for a selection", () => {
    const result = runAgent("icon Home", iconDoc(), []);
    expect(result.changedIds).toEqual([]);
    expect(result.reply).toBe("Select something first.");
  });
});
