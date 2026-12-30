import { beforeEach, expect, test } from "bun:test";
import { Window } from "../window.ts";
import type { Actions } from "../../src/app/commands/actions.ts";
import { layersAt } from "../../src/canvas/input/tools.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import type { MenuItem } from "../../src/ui/menu.ts";
import { findNode } from "../../src/core/design/tree.ts";

const page = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: page, document: page.document, location: page.location });
page.document.body.innerHTML = '<div id="toast"></div>';
const { canvasItems, screenItems } = await import("../../src/app/commands/canvas-menu.ts");

const label = createNode("text", { name: "Label", text: "Go", x: 0, y: 0, w: 80, h: 20 });
const button = createNode("frame", { name: "Button", x: 10, y: 10, w: 80, h: 20, children: [label] });
const home = createNode("frame", { name: "Home", x: 100, y: 100, w: 300, h: 300, screen: { start: true }, children: [button] });
const about = createNode("frame", { name: "About", x: 500, y: 100, w: 300, h: 300 });

let editor: Editor;
let calls: string[];
const actions = new Proxy({} as Actions, { get: (_, name) => () => void calls.push(String(name)) });
const world = { x: 120, y: 115 };

const labels = (items: MenuItem[]): string[] => items.flatMap((item) => (item === "separator" ? [] : [item.label]));
const run = (items: MenuItem[], name: string): void => {
  const item = items.find((entry) => entry !== "separator" && entry.label === name);
  if (!item || item === "separator") throw new Error(`No ${name}`);
  item.run();
};

beforeEach(() => {
  const window = new Window();
  Object.assign(globalThis, { window, document: window.document });
  document.body.innerHTML = '<aside id="inspector"></aside>';
  const doc = createDoc();
  doc.root.push(structuredClone(home), structuredClone(about));
  editor = new Editor(doc);
  calls = [];
});

const setCardInView = (isInView: boolean): void => {
  const width = isInView ? 200 : 0;
  Object.defineProperty(window, "innerWidth", { value: 1200, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
  const card = document.querySelector<HTMLElement>("#inspector")!;
  card.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: width, bottom: width, width, height: width }) as DOMRect;
  card.checkVisibility = () => isInView;
};

test("what the edit card has a button for is offered only while the card is away", () => {
  editor.select([label.id]);
  setCardInView(true);
  const beside = labels(canvasItems(editor, actions, 0, 0));
  setCardInView(false);
  const alone = labels(canvasItems(editor, actions, 0, 0));
  for (const name of ["Duplicate", "Delete", "Lock selection"]) {
    expect(beside).not.toContain(name);
    expect(alone).toContain(name);
  }
});

test("the layers under the pointer can be selected, each once", () => {
  editor.select([label.id]);
  const items = canvasItems(editor, actions, 0, 0, { world, under: layersAt(editor, world) });
  expect(labels(items).filter((name) => name.startsWith("Select “"))).toEqual(["Select “Button”", "Select “Home”"]);
  run(items, "Select “Home”");
  expect(editor.selectedIds()).toEqual([home.id]);
});

test("empty canvas offers what can be placed there, only with a place", () => {
  expect(labels(canvasItems(editor, actions, 0, 0))).not.toContain("New screen here");
  run(canvasItems(editor, actions, 0, 0, { world: { x: 900, y: 40 }, under: [] }), "New screen here");
  const added = findNode(editor.doc.root, editor.selectedIds()[0])!;
  expect([added.type, added.x, added.y]).toEqual(["frame", 900, 40]);
});

test("another screen can become the start screen", () => {
  expect(labels(screenItems(editor, actions, home.id))).not.toContain("Make it the start screen");
  run(screenItems(editor, actions, about.id), "Make it the start screen");
  expect(editor.doc.root.filter((frame) => frame.screen?.start).map((frame) => frame.name)).toEqual(["About"]);
});
