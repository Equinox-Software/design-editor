import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";

const window = new Window();
Object.assign(globalThis, { window, document: window.document, File: window.File, FileReader: window.FileReader });
const { attachClipboardInput } = await import("../../src/canvas/input/clipboard-input.ts");

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#FF0000"/></svg>`;

let editor: Editor;
let page: Document;
let viewport: HTMLElement;
let toasts: string[];
let opened: string[];

beforeEach(() => {
  const fresh = new Window();
  Object.assign(globalThis, { window: fresh, document: fresh.document });
  page = fresh.document;
  viewport = page.body.appendChild(page.createElement("div"));
  editor = new Editor(createDoc("Clipboard"));
  editor.doc.root.push(createNode("rect", { name: "Box", w: 10, h: 10 }));
  editor.select([editor.doc.root[0].id]);
  toasts = [];
  opened = [];
  attachClipboardInput(
    editor,
    viewport,
    (message) => void toasts.push(message),
    (file) => void opened.push(file.name),
  );
});

/** An event as the browser sends it, with a clipboard or files a script cannot make. */
function send(target: EventTarget, type: string, extra: object): Event {
  const event = new (page.defaultView as typeof globalThis.window & typeof globalThis).Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, extra);
  target.dispatchEvent(event);
  return event;
}

function clipboard(text = ""): { clipboardData: object; text: () => string } {
  let held = text;
  return {
    text: () => held,
    clipboardData: { items: [], files: [], getData: () => held, setData: (_type: string, value: string) => (held = value) },
  };
}

const names = (): string[] => editor.doc.root.map((node) => node.name);
const drop = (...files: File[]): Event => send(viewport, "drop", { dataTransfer: { files }, clientX: 0, clientY: 0 });

describe("copy, cut and paste", () => {
  test("a copied layer comes back as a second one", () => {
    const board = clipboard();
    expect(send(page.body, "copy", board).defaultPrevented).toBe(true);
    send(page.body, "paste", board);
    expect(names()).toHaveLength(2);
    expect(new Set(editor.doc.root.map((node) => node.id)).size).toBe(2);
  });

  test("cut takes the layer away and paste brings it back", () => {
    const board = clipboard();
    send(page.body, "cut", board);
    expect(names()).toEqual([]);
    send(page.body, "paste", board);
    expect(names()).toEqual(["Box"]);
  });

  test("leaves the clipboard alone when nothing is selected", () => {
    editor.select([]);
    const board = clipboard("a text from elsewhere");
    expect(send(page.body, "copy", board).defaultPrevented).toBe(false);
    expect(board.text()).toBe("a text from elsewhere");
  });

  test("leaves fields to the browser", () => {
    const field = page.body.appendChild(page.createElement("input"));
    const board = clipboard("typed");
    expect(send(field, "cut", board).defaultPrevented).toBe(false);
    expect(send(field, "paste", board).defaultPrevented).toBe(false);
    expect(names()).toEqual(["Box"]);
  });

  test("changes nothing in a design that is only for reading", () => {
    const board = clipboard();
    send(page.body, "copy", board);
    editor.readOnly = true;
    send(page.body, "cut", board);
    send(page.body, "paste", board);
    expect(names()).toEqual(["Box"]);
  });

  test("says so when there is nothing to paste", () => {
    send(page.body, "paste", clipboard());
    expect(toasts).toEqual(["Nothing to paste"]);
  });
});

describe("dropped files", () => {
  test("a picture becomes layers", async () => {
    drop(new window.File([SVG], "logo.svg", { type: "image/svg+xml" }));
    for (let tries = 0; names().length < 2 && tries < 100; tries += 1) await Bun.sleep(5);
    expect(names()).toEqual(["Box", "logo"]);
  });

  test("a design is opened instead of added", () => {
    drop(new window.File(["design"], "shop.slate"));
    expect(opened).toEqual(["shop.slate"]);
    expect(names()).toEqual(["Box"]);
  });

  test("anything else is refused with a hint of what works", () => {
    drop(new window.File(["%PDF"], "offer.pdf", { type: "application/pdf" }));
    expect(opened).toEqual([]);
    expect(toasts[0]).toContain(".slate");
  });

  test("a design that is only for reading takes none", () => {
    editor.readOnly = true;
    expect(drop(new window.File([SVG], "logo.svg", { type: "image/svg+xml" })).defaultPrevented).toBe(false);
    expect(toasts).toEqual([]);
  });
});
