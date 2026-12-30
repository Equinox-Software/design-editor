import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { LARGE_DESIGN_LAYERS } from "../../src/core/design/large-file.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";

const window = new Window({ url: "http://localhost:3000/" });
Object.assign(globalThis, { window, document: window.document, location: window.location });
const { createChecks } = await import("../../src/app/panels/checks.ts");

const tinyText = () => createNode("text", { name: "Tiny", text: "Tiny", fontSize: 4, w: 80, h: 20 });

function design(layers: number, tinyTexts = 1): DesignDoc {
  const doc = createDoc("Design");
  const plain = Array.from({ length: layers - tinyTexts - 1 }, () => createNode("rect", { w: 40, h: 40 }));
  doc.root.push(createNode("frame", { name: "Home", w: 400, h: 800, children: [...Array.from({ length: tinyTexts }, tinyText), ...plain] }));
  return doc;
}

function setup(doc: DesignDoc) {
  const editor = new Editor(doc);
  let late = 0;
  const checks = createChecks(editor, () => void (late += 1));
  const button = window.document.querySelector<HTMLElement>("#checks-open")!;
  checks.renderButton();
  editor.onChange(checks.renderButton);
  return { editor, checks, late: () => late, count: () => Number(button.dataset.count), rest: () => window.happyDOM.waitUntilComplete() };
}

const addTinyText = (editor: Editor): void => editor.update((doc) => void doc.root[0].children.push(tinyText()));

describe("the checks of the button", () => {
  beforeEach(() => {
    window.document.body.innerHTML = '<button id="checks-open"><span class="checks-badge"></span></button>';
  });

  test("follow each change of a small design at once", () => {
    const { editor, count, late } = setup(design(20));
    const before = count();
    addTinyText(editor);
    expect(count()).toBeGreaterThan(before);
    expect(late()).toBe(0);
  });

  test("run once after several changes of a large design, and after undo", async () => {
    const { editor, checks, count, late, rest } = setup(design(LARGE_DESIGN_LAYERS));
    const before = count();
    const known = checks.known();
    for (let press = 0; press < 5; press += 1) addTinyText(editor);
    expect(count()).toBe(before);
    expect(checks.known()).toBe(known);
    await rest();
    expect(late()).toBe(1);
    expect(count()).toBeGreaterThan(before);
    expect(checks.known()).toHaveLength(count());

    for (let press = 0; press < 5; press += 1) editor.undo();
    await rest();
    expect(late()).toBe(2);
    expect(count()).toBe(before);
  });

  test("never show the findings of the design that was open before", async () => {
    const { editor, checks, count, rest } = setup(design(LARGE_DESIGN_LAYERS));
    editor.replaceDoc(design(LARGE_DESIGN_LAYERS, 4));
    expect(checks.known()).toEqual([]);
    await rest();
    expect(count()).toBe(checks.findings().length);
    expect(checks.known().length).toBeGreaterThan(0);

    editor.replaceDoc(design(20, 2));
    expect(checks.known()).toBe(checks.findings());
    expect(count()).toBe(checks.findings().length);
  });

  test("are right at once for who asks for them", () => {
    const { editor, checks } = setup(design(LARGE_DESIGN_LAYERS));
    const before = checks.findings().length;
    addTinyText(editor);
    expect(checks.findings().length).toBeGreaterThan(before);
  });

  test("catch up after a drag that began while they waited and changed nothing", async () => {
    const { editor, count, late, rest } = setup(design(LARGE_DESIGN_LAYERS));
    const before = count();
    addTinyText(editor);
    editor.beginHistory();
    await rest();
    expect(late()).toBe(0);
    editor.commitHistory();
    editor.emit();
    await rest();
    expect(late()).toBe(1);
    expect(count()).toBeGreaterThan(before);
  });
});
