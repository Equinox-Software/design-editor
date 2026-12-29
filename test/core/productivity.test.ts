import { describe, expect, test } from "bun:test";
import { applyCheckFix, designChecks } from "../../src/core/checks.ts";
import { pickLayer } from "../../src/canvas/pick-layer.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { computeLayout, hitTest } from "../../src/core/layout.ts";
import { createDoc, createNode } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";
import { copyStyle, pasteStyle } from "../../src/core/style-clipboard.ts";
import { hideOthers, setLayersLocked, showAllLayers } from "../../src/core/structure.ts";
import { inferActionLabel } from "../../src/core/history.ts";
import { DOCUMENT_PRESETS, presetChoice } from "../../src/features/document/document-view.ts";
import { dismissOnboarding, loadOnboarding, markOnboardingStep, resetOnboarding } from "../../src/ui/onboarding.ts";

const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
};

describe("actionable checks", () => {
  test("findings carry fixes and applying them clears the problem", () => {
    const doc = createDoc();
    const home = createNode("frame", { name: "Home", w: 320, h: 480, fill: "#FFFFFF" });
    const tiny = createNode("text", { name: "Tiny", x: 20, y: 20, w: 200, h: 30, text: "Hi", fontSize: 9, textColor: "#111111" });
    const cut = createNode("text", { name: "Cut", x: 20, y: 80, w: 40, h: 16, text: "far too much text for this box", fontSize: 14 });
    const target = createNode("rect", { name: "Tap", x: 20, y: 140, w: 12, h: 12, link: { screen: "Home" } });
    const low = createNode("text", { name: "Low", x: 120, y: 20, w: 150, h: 30, text: "Dim", fontSize: 16, textColor: "#CCCCCC" });
    home.children.push(tiny, cut, target, low);
    doc.root.push(home);

    const before = designChecks(doc);
    const fixOf = (nodeName: string, kind: string) => before.find((finding) => finding.message.includes(`"${nodeName}"`) && finding.fix?.kind === kind)?.fix;
    const sizeFix = fixOf("Tiny", "font-size");
    const heightFix = fixOf("Cut", "fit-height");
    const targetFix = fixOf("Tap", "target-size");
    const colorFix = fixOf("Low", "text-color");
    expect(sizeFix).toMatchObject({ kind: "font-size", size: 12 });
    expect(heightFix?.kind).toBe("fit-height");
    expect(targetFix).toMatchObject({ kind: "target-size", width: 24, height: 24 });
    expect(colorFix?.kind).toBe("text-color");

    applyCheckFix(doc, tiny.id, sizeFix!);
    applyCheckFix(doc, cut.id, heightFix!);
    applyCheckFix(doc, target.id, targetFix!);
    applyCheckFix(doc, low.id, colorFix!);
    const after = designChecks(doc);
    expect(after.some((finding) => finding.message.includes('"Tiny"') && finding.kind === "Text")).toBe(false);
    expect(after.some((finding) => finding.message.includes('"Cut"') && finding.kind === "Text")).toBe(false);
    expect(after.some((finding) => finding.message.includes('"Tap"'))).toBe(false);
    expect(after.some((finding) => finding.message.includes('"Low"') && finding.kind === "Contrast")).toBe(false);
  });
});

describe("comment threads format", () => {
  test("replies round-trip inside the comment block", () => {
    const source = `name "Threads"

comment 20 30 author "Ada" {
  Main **note**

  reply "Bob" {
    First reply

    second line
  }
  reply "You" {
    Answer
  }
}
`;
    const doc = parseDesign(source);
    const comment = doc.comments?.[0];
    expect(comment?.text).toBe("Main **note**");
    expect(comment?.replies?.map(({ author, text }) => ({ author, text }))).toEqual([
      { author: "Bob", text: "First reply\n\nsecond line" },
      { author: "You", text: "Answer" },
    ]);
    const again = parseDesign(serializeDesign(doc));
    expect(again.comments?.[0].text).toBe(comment?.text);
    expect(again.comments?.[0].replies?.map(({ author, text }) => ({ author, text }))).toEqual(comment?.replies?.map(({ author, text }) => ({ author, text })));
  });
});

describe("locking and hiding layers", () => {
  test("locked survives the .slate format and is skipped when picking on the canvas", () => {
    const source = `name "Locked"

frame "Screen" 0 0 320 480 {
  rect "Box" 10 10 50 50 {
    locked
  }
}
`;
    const doc = parseDesign(source);
    expect(doc.root[0].children[0].locked).toBe(true);
    expect(serializeDesign(doc)).toBe(source);

    const design = createDoc();
    const bottom = createNode("rect", { name: "Bottom", x: 10, y: 10, w: 60, h: 60 });
    const top = createNode("rect", { name: "Top", x: 10, y: 10, w: 60, h: 60, locked: true });
    design.root.push(bottom, top);
    const layout = computeLayout(design);
    expect(hitTest(layout, design, 20, 20)?.node.id).toBe(bottom.id);
    const editor = new Editor(design);
    expect(pickLayer(editor, editor.layout().get(top.id)!)).toBeNull();
  });

  test("hide others keeps selected layers, their children and ancestors; show all restores", () => {
    const doc = createDoc();
    const screen = createNode("frame", { name: "Screen", w: 300, h: 300 });
    const other = createNode("rect", { name: "Other" });
    const chosen = createNode("frame", { name: "Chosen", children: [createNode("text", { name: "Child", text: "Hi" })] });
    screen.children.push(other, chosen);
    doc.root.push(screen);
    expect(hideOthers(doc, [chosen.id])).toBeGreaterThan(0);
    expect([screen.visible, chosen.visible, chosen.children[0].visible, other.visible]).toEqual([true, true, true, false]);
    expect(showAllLayers(doc)).toBe(1);
    expect(other.visible).toBe(true);
    expect(setLayersLocked(doc, [chosen.id], true)).toBe(1);
    expect(chosen.locked).toBe(true);
    expect(setLayersLocked(doc, [chosen.id], false)).toBe(1);
    expect(chosen.locked).toBeUndefined();
  });

  test("locking is named in the undo history", () => {
    const before = createDoc();
    before.root.push(createNode("rect", { name: "Box" }));
    const after = structuredClone(before);
    after.root[0].locked = true;
    expect(inferActionLabel(before, after)).toBe("Changed lock");
  });
});

describe("copy and paste styles", () => {
  test("copies appearance and text style without touching position or content", () => {
    const source = createNode("rect", {
      name: "Source",
      fill: "@accent",
      radius: 12,
      opacity: 0.5,
      border: { color: "#111111", width: 2 },
      shadow: { color: "#00000022", x: 0, y: 2, blur: 6, spread: 0 },
    });
    const target = createNode("rect", { name: "Target", x: 90, y: 80, w: 40, h: 30, fill: "#FFFFFF", radius: 4, opacity: 1 });
    pasteStyle(target, copyStyle(source));
    expect(target).toMatchObject({
      name: "Target",
      x: 90,
      y: 80,
      w: 40,
      h: 30,
      fill: "@accent",
      radius: 12,
      opacity: 0.5,
      border: { color: "#111111", width: 2 },
      shadow: { color: "#00000022", x: 0, y: 2, blur: 6, spread: 0 },
    });

    const textSource = createNode("text", { name: "Label", text: "Stay", fontSize: 22, fontWeight: 700, textColor: "#3355FF", align: "center" });
    const textTarget = createNode("text", { name: "Other", text: "Keep me", fontSize: 12, fontWeight: 400 });
    pasteStyle(textTarget, copyStyle(textSource));
    expect(textTarget).toMatchObject({ text: "Keep me", fontSize: 22, fontWeight: 700, textColor: "#3355FF", align: "center" });
    const icon = createNode("icon", { name: "Icon", textColor: "#000000", icon: { set: "mdi", name: "home" } });
    pasteStyle(icon, copyStyle(textSource));
    expect(icon.textColor).toBe("#3355FF");
  });
});

describe("history labels and recovery", () => {
  test("next undo and redo labels follow the stacks", () => {
    const editor = new Editor(createDoc("Labels"));
    editor.update((doc) => {
      doc.name = "One";
    }, "Renamed design");
    editor.update((doc) => {
      doc.name = "Two";
    }, "Edited name");
    expect(editor.nextUndoLabel()).toBe("Edited name");
    expect(editor.nextRedoLabel()).toBeNull();
    editor.undo();
    expect(editor.nextUndoLabel()).toBe("Renamed design");
    expect(editor.nextRedoLabel()).toBe("Edited name");
    editor.redo();
    expect(editor.nextUndoLabel()).toBe("Edited name");
  });
});

describe("export presets", () => {
  test("document export presets provide valid starting choices", () => {
    expect(DOCUMENT_PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(presetChoice("review")).toMatchObject({ comments: "all", flow: false, tasks: true });
    expect(presetChoice("handoff")).toMatchObject({ comments: "open", tokens: true, stories: true });
    expect(presetChoice("missing")).toBeNull();
  });
});

describe("onboarding state", () => {
  test("remembers completed steps and dismissal", () => {
    const storage = memory();
    expect(loadOnboarding(storage)).toEqual({ dismissed: false, completed: [] });
    expect(markOnboardingStep("preview", storage)).toBe(true);
    expect(markOnboardingStep("preview", storage)).toBe(false);
    expect(loadOnboarding(storage)).toEqual({ dismissed: false, completed: ["preview"] });
    dismissOnboarding(storage);
    expect(loadOnboarding(storage)).toEqual({ dismissed: true, completed: ["preview"] });
    resetOnboarding(storage);
    expect(loadOnboarding(storage)).toEqual({ dismissed: false, completed: [] });
    const broken = {
      getItem: () => "{bad",
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    expect(loadOnboarding(broken)).toEqual({ dismissed: false, completed: [] });
  });
});
