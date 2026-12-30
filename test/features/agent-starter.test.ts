import { describe, expect, test } from "bun:test";
import { designChecks } from "../../src/core/checks/checks.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { findNode } from "../../src/core/design/tree.ts";
import { runAgent } from "../../src/features/agent/agent.ts";
import { STARTER_PROMPTS } from "../../src/features/agent/starter-prompts.ts";
import { createAgentHistory } from "../../src/features/agent/agent-history.ts";

function assistDoc() {
  const doc = createDoc("Assist");
  const frame = createNode("frame", {
    id: "home",
    name: "Frame",
    screen: { id: "Home" },
    w: 320,
    h: 480,
    fill: "#FFFFFF",
    children: [
      createNode("text", { id: "dim", name: "Text", x: 20, y: 20, w: 160, h: 28, text: "Low contrast", fontSize: 16, textColor: "#DDDDDD" }),
      createNode("rect", { id: "box", name: "Rectangle 1", x: 20, y: 80, w: 80, h: 40, fill: "#EEEEEE" }),
    ],
  });
  doc.root.push(frame);
  return doc;
}

describe("starter prompts", () => {
  test("offers the four one-click requests", () => {
    expect(STARTER_PROMPTS.map((prompt) => prompt.label())).toEqual([
      "Make this screen responsive",
      "Fix contrast issues",
      "Rename layers meaningfully",
      "Create a matching empty state",
    ]);
  });

  test("fix contrast issues repairs low-contrast text", () => {
    const doc = assistDoc();
    const result = runAgent("fix contrast issues", doc, []);
    expect(result.changedIds).toEqual(["dim"]);
    expect(designChecks(result.doc).some((finding) => finding.kind === "Contrast" && finding.nodeId === "dim")).toBe(false);
    expect(result.doc).not.toBe(doc);
    const clean = runAgent("fix contrast issues", result.doc, []);
    expect(clean.doc).toBe(result.doc);
    expect(clean.reply).toContain("No contrast issues");
  });

  test("make this screen responsive adds resize rules to the screen's layers", () => {
    const doc = assistDoc();
    const result = runAgent("make this screen responsive", doc, []);
    expect(result.changedIds).toEqual(["home", "dim", "box"]);
    expect(findNode(result.doc.root, "dim")!.resize).toEqual({ x: expect.any(String), y: expect.any(String) });
    expect(findNode(result.doc.root, "box")!.resize).toEqual({ x: expect.any(String), y: expect.any(String) });
    const again = runAgent("make this screen responsive", result.doc, []);
    expect(again.doc).toBe(result.doc);
    expect(again.reply).toContain("already responsive");
  });

  test("rename layers meaningfully gives generic layers readable names", () => {
    const doc = assistDoc();
    const result = runAgent("rename layers meaningfully", doc, []);
    expect(findNode(result.doc.root, "home")!.name).toBe("Home");
    expect(findNode(result.doc.root, "dim")!.name).toBe("Low contrast");
    expect(findNode(result.doc.root, "box")!.name).toBe("Box");
    expect(result.reply).toContain("Renamed 3 layers");
    const again = runAgent("rename layers meaningfully", result.doc, []);
    expect(again.doc).toBe(result.doc);
    expect(again.reply).toContain("already has a meaningful name");
  });

  test("create a matching empty state adds a centered empty state to the screen", () => {
    const doc = assistDoc();
    const result = runAgent("create a matching empty state", doc, []);
    const frame = findNode(result.doc.root, "home")!;
    const empty = frame.children.find((child) => child.name === "Empty state")!;
    expect(empty.type).toBe("frame");
    expect(empty.children.map((child) => child.name)).toEqual([
      "Empty state icon background",
      "Empty state symbol",
      "Empty state title",
      "Empty state message",
      "Empty state action",
    ]);
    expect(empty.children[4].children[0].text).toBe("Get started");
    expect(result.reply).toContain('Added an empty state to "Frame"');
  });

  test("works on a document without screens yet", () => {
    const result = runAgent("create a matching empty state", createDoc(), []);
    expect(result.doc.root).toHaveLength(1);
    expect(result.doc.root[0].children.some((child) => child.name === "Empty state")).toBe(true);
  });
});

describe("agent task history", () => {
  test("records changes, keeps a link to the layers and undoes them on top of later edits", () => {
    const history = createAgentHistory();
    const before = assistDoc();
    const result = runAgent("rename layers meaningfully", before, ["box"]);
    const entry = history.record({ title: "Rename box", kind: "changes", before, after: result.doc, changedIds: ["box"] });
    expect(entry).not.toBeNull();
    expect(entry!.changes.map((change) => change.name)).toEqual(["Box"]);
    expect(entry!.changedIds).toEqual(["box"]);
    expect(history.entries()).toHaveLength(1);

    const current = structuredClone(result.doc);
    current.name = "Edited later";
    const reverted = history.revert(entry!.id, current)!;
    expect(reverted.applied).toBe(1);
    expect(findNode(reverted.doc.root, "box")?.name).toBe("Rectangle 1");
    expect(reverted.doc.name).toBe("Edited later");
    expect(entry!.status).toBe("reverted");
    expect(history.revert(entry!.id, current)).toBeNull();
    expect(history.record({ title: "Nothing", kind: "changes", before, after: structuredClone(before) })).toBeNull();
  });

  test("keeps only the newest entries", () => {
    const history = createAgentHistory(2);
    const doc = assistDoc();
    for (let index = 0; index < 3; index += 1) {
      const after = structuredClone(doc);
      after.root[0].children[0].x = 20 + index + 1;
      history.record({ title: `Task ${index}`, kind: "changes", before: doc, after });
    }
    expect(history.entries().map((entry) => entry.title)).toEqual(["Task 2", "Task 1"]);
  });
});
