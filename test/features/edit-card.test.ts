import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { designChecks } from "../../src/core/checks/checks.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { findNode } from "../../src/core/design/tree.ts";

const window = new Window();
const names = ["document", "window", "CustomEvent", "Event", "HTMLInputElement", "HTMLTextAreaElement", "localStorage"] as const;
for (const name of names) (globalThis as Record<string, unknown>)[name] = name === "window" ? window : (window as unknown as Record<string, unknown>)[name];
const page = window.document;
const { attachInspector, renderInspector } = await import("../../src/features/inspector/inspector.ts");
const { layerIssues } = await import("../../src/features/checks/issue-card.ts");
const { applyFixes, issuesOf, offersFor } = await import("../../src/features/checks/issues.ts");
const { isEntering } = await import("../../src/ui/keep-focus.ts");

const pointer = (type: string, clientX: number): Event => Object.assign(new window.Event(type, { bubbles: true }), { button: 0, pointerId: 1, clientX });
const key = (name: string, shiftKey = false): Event => new window.KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true });

function open(node: DesignNode): { editor: Editor; card: HTMLElement; current: () => DesignNode; input: (label: string) => HTMLInputElement } {
  const design = createDoc("card");
  design.root.push(createNode("frame", { name: "Home", w: 320, h: 480, fill: "#ffffff", children: [node] }));
  const editor = new Editor(design);
  editor.select([node.id]);
  const card = page.createElement("div");
  page.body.append(card);
  attachInspector(editor, card);
  renderInspector(editor, card);
  const input = (label: string): HTMLInputElement =>
    [...card.querySelectorAll<HTMLElement>(".field")].find((field) => field.querySelector("span")?.textContent === label)!.querySelector("input")!;
  return { editor, card, current: () => findNode(editor.doc.root, node.id)!, input };
}

beforeEach(() => page.body.replaceChildren());

describe("the edit card", () => {
  test("dragging a label changes the value as one step", () => {
    const { editor, current, input } = open(createNode("rect", { name: "Box", x: 10, y: 10, w: 50, h: 50 }));
    const label = input("X").parentElement!.querySelector<HTMLElement>("span")!;
    label.setPointerCapture = () => {};
    label.dispatchEvent(pointer("pointerdown", 100));
    label.dispatchEvent(pointer("pointermove", 110));
    expect(current().x).toBe(20);
    label.dispatchEvent(pointer("pointermove", 125));
    label.dispatchEvent(pointer("pointerup", 125));
    expect(current().x).toBe(35);
    expect(editor.isPending()).toBe(false);
    editor.undo();
    expect(current().x).toBe(10);
    expect(editor.canUndo()).toBe(false);
  });

  test("arrow keys step, with Shift by ten, and stay in range", () => {
    const { current, input } = open(createNode("rect", { name: "Box", x: 10, y: 10, w: 5, h: 50 }));
    input("X").dispatchEvent(key("ArrowUp"));
    input("X").dispatchEvent(key("ArrowUp", true));
    expect(current().x).toBe(21);
    input("W").dispatchEvent(key("ArrowDown", true));
    expect(current().w).toBe(1);
  });

  test("a redraw keeps the focus on the same field, and Escape takes back what was typed", () => {
    const { editor, card, input } = open(createNode("rect", { name: "Box", x: 10, y: 10, w: 50, h: 50 }));
    const before = input("Y");
    before.focus();
    before.value = "99";
    expect(isEntering(card)).toBe(true);
    before.dispatchEvent(key("Escape"));
    expect(before.value).toBe("10");
    expect(isEntering(card)).toBe(false);
    editor.update((doc) => {
      doc.root[0].children[0].y = 12;
    });
    renderInspector(editor, card);
    expect(input("Y")).not.toBe(before);
    expect(page.activeElement).toBe(input("Y"));
    expect(input("Y").value).toBe("12");
  });

  test("a section stays the way it was left", () => {
    const node = createNode("rect", { name: "Box", w: 50, h: 50 });
    const { editor, card } = open(node);
    const sizing = (): HTMLDetailsElement => card.querySelector<HTMLDetailsElement>('[data-section="Sizing and constraints"]')!;
    expect(sizing().open).toBe(false);
    sizing().querySelector("summary")!.click();
    editor.update((doc) => {
      doc.root[0].children[0].x = 4;
    });
    renderInspector(editor, card);
    expect(sizing().open).toBe(true);
  });
});

describe("recommendations", () => {
  test("texts with the same colors are one issue, repaired by their token first", () => {
    const design = createDoc("issues");
    design.tokens = { muted: "#8a8a8a" };
    const texts = ["One", "Two"].map((text, index) => createNode("text", { name: text, text, x: 20, y: 40 * index, w: 200, h: 24, textColor: "@muted" }));
    design.root.push(createNode("frame", { name: "Home", w: 320, h: 480, fill: "#ffffff", children: texts }));
    const issues = issuesOf(designChecks(design).filter(({ kind }) => kind === "Contrast"));
    expect(issues.map((issue) => issue.length)).toEqual([2]);
    const [token, shade] = offersFor(design, issues[0]);
    expect(token.fixes).toHaveLength(1);
    expect(token.note).toContain("2 layers");
    expect(shade.fixes.map(({ nodeId }) => nodeId)).toEqual(texts.map(({ id }) => id));
    expect(applyFixes(design, token.fixes)).toBe(true);
    expect(applyFixes(design, token.fixes)).toBe(false);
    expect(designChecks(design).some(({ kind }) => kind === "Contrast")).toBe(false);
  });

  test("a layer without a name gets one right in the card", () => {
    const design = createDoc("names");
    const picture = createNode("image", { name: "IMG_1.png", image: "photo", x: 20, y: 20, w: 40, h: 40 });
    design.root.push(createNode("frame", { name: "Home", w: 320, h: 480, children: [picture] }));
    const findings = designChecks(design).filter(({ kind }) => kind === "Accessibility");
    const box = layerIssues(design, findings, (fixes) => applyFixes(design, fixes))!;
    box.querySelector("input")!.value = "Oak table";
    box.querySelector("form")!.dispatchEvent(new window.Event("submit", { cancelable: true }));
    expect(findNode(design.root, picture.id)!.name).toBe("Oak table");
    expect(layerIssues(design, [], () => {})).toBeNull();
  });
});
