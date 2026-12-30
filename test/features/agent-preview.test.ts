import { describe, expect, test } from "bun:test";
import { runAgent } from "../../src/features/agent/agent.ts";
import { applyAgentChanges, diffDocuments } from "../../src/features/agent/agent-diff.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { findNode } from "../../src/core/design/tree.ts";

function sampleDoc() {
  const doc = createDoc("Preview");
  doc.tokens.primary = "#3366FF";
  const frame = createNode("frame", {
    id: "frame1",
    name: "Home",
    x: 0,
    y: 0,
    w: 390,
    h: 844,
    children: [
      createNode("rect", { id: "btn1", name: "Button", x: 20, y: 20, w: 140, h: 44, fill: "#4F6BF0" }),
      createNode("text", { id: "title1", name: "Title", x: 20, y: 90, w: 200, h: 32, text: "Hello" }),
    ],
  });
  doc.root.push(frame);
  return doc;
}

describe("agent change previews", () => {
  test("an added layer is one change with its subtree summary", () => {
    const doc = sampleDoc();
    const result = runAgent("add a button", doc, []);
    const changes = diffDocuments(doc, result.doc);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: "added", type: "node", name: "Button", layers: 2 });
    expect(changes[0].details.join(" ")).toContain("layers");
  });

  test("changed properties and removed layers get readable details", () => {
    const doc = sampleDoc();
    const filled = runAgent("fill #ff0000", doc, ["btn1"]);
    expect(diffDocuments(doc, filled.doc)).toEqual([expect.objectContaining({ kind: "changed", name: "Button", details: ["fill #4F6BF0 → #ff0000"] })]);
    const removed = runAgent("delete", doc, ["btn1"]);
    const changes = diffDocuments(doc, removed.doc);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: "removed", name: "Button", layers: 1 });
  });

  test("applying only selected changes keeps the rest of the design", () => {
    const doc = sampleDoc();
    const result = runAgent("link to Home", doc, ["btn1", "title1"]);
    const changes = diffDocuments(doc, result.doc);
    expect(changes.map((change) => change.name)).toEqual(["Button", "Title"]);

    const onlyButton = applyAgentChanges(doc, result.doc, [changes[0].id]);
    expect(onlyButton.applied).toBe(1);
    expect(onlyButton.skipped).toEqual([]);
    expect(findNode(onlyButton.doc.root, "btn1")?.link).toEqual({ screen: "Home" });
    expect(findNode(onlyButton.doc.root, "title1")?.link).toBeUndefined();

    const onlyTitle = applyAgentChanges(doc, result.doc, [changes[1].id]);
    expect(findNode(onlyTitle.doc.root, "btn1")?.link).toBeUndefined();
    expect(findNode(onlyTitle.doc.root, "title1")?.link).toEqual({ screen: "Home" });

    const all = applyAgentChanges(
      doc,
      result.doc,
      changes.map((change) => change.id),
    );
    expect(serializeDesign(all.doc)).toBe(serializeDesign(result.doc));
  });

  test("partial apply can add a layer and leave out a removal or property edit", () => {
    const doc = sampleDoc();
    const added = runAgent("add text Hello world", doc, []);
    const addChanges = diffDocuments(doc, added.doc);
    expect(applyAgentChanges(doc, added.doc, [addChanges[0].id]).doc.root).toHaveLength(2);

    const deleted = runAgent("delete", doc, ["btn1"]);
    const removeChange = diffDocuments(doc, deleted.doc)[0];
    const removed = applyAgentChanges(doc, deleted.doc, [removeChange.id]).doc;
    expect(removed.root[0].children.map((child) => child.id)).toEqual(["title1"]);
    expect(applyAgentChanges(doc, deleted.doc, []).applied).toBe(0);
  });

  test("added screens, states and tokens are individual changes", () => {
    const doc = sampleDoc();
    const withScreen = runAgent("new screen Settings", doc, []);
    const screenChanges = diffDocuments(doc, withScreen.doc);
    expect(screenChanges).toEqual([expect.objectContaining({ kind: "added", name: "Settings" })]);
    const onlyScreen = applyAgentChanges(doc, withScreen.doc, [screenChanges[0].id]).doc;
    expect(onlyScreen.root.map((node) => node.name)).toEqual(["Home", "Settings"]);

    const withState = runAgent("add state loading", doc, ["frame1"]);
    const stateChanges = diffDocuments(doc, withState.doc);
    expect(stateChanges).toEqual([expect.objectContaining({ kind: "added" })]);
    const onlyState = applyAgentChanges(doc, withState.doc, [stateChanges[0].id]).doc;
    expect(onlyState.root.map((node) => node.name)).toEqual(["Home", "Home (loading)"]);

    const after = structuredClone(doc);
    after.tokens.primary = "#112233";
    after.tokens.accent = "#778899";
    const tokenChanges = diffDocuments(doc, after);
    expect(tokenChanges.map((change) => [change.type, change.kind, change.name])).toEqual([
      ["token", "added", "accent"],
      ["token", "changed", "primary"],
    ]);
    const added = applyAgentChanges(doc, after, [tokenChanges[0].id]).doc;
    expect(added.tokens.accent).toBe("#778899");
    expect(added.tokens.primary).toBe("#3366FF");
    const changed = applyAgentChanges(doc, after, [tokenChanges[1].id]).doc;
    expect(changed.tokens.primary).toBe("#112233");
    expect(changed.tokens.accent).toBeUndefined();
    const both = applyAgentChanges(
      doc,
      after,
      tokenChanges.map((change) => change.id),
    ).doc;
    expect(both.tokens).toEqual(after.tokens);
  });

  test("applies cleanly on top of unrelated later edits when ids still match", () => {
    const doc = sampleDoc();
    const result = runAgent("rename to Submit", doc, ["btn1"]);
    const change = diffDocuments(doc, result.doc)[0];
    const current = structuredClone(doc);
    current.root[0].name = "Renamed later";
    const applied = applyAgentChanges(doc, result.doc, [change.id], current);
    expect(applied.applied).toBe(1);
    expect(applied.doc.root[0].name).toBe("Renamed later");
    expect(findNode(applied.doc.root, "btn1")?.name).toBe("Submit");
  });
});
