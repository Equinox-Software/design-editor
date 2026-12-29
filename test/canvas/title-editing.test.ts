import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { enterTextEdit, enterTitleEdit } from "../../src/canvas/text-editing.ts";
import { createDoc, createNode } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";

const window = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window, document: window.document });
afterAll(() => window.close());

let editor: Editor;
let title: HTMLElement;

beforeEach(() => {
  editor = new Editor(createDoc());
  const frame = createNode("frame", { name: "Login" });
  editor.doc.root.push(frame);
  document.body.innerHTML = `<div id="world"><div class="node" data-id="${frame.id}"><span class="frame-title">Login</span></div></div>`;
  title = document.querySelector<HTMLElement>(".frame-title")!;
  enterTitleEdit(editor, frame.id);
});

const press = (key: string): void => void title.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }) as unknown as Event);

describe("renaming a frame on its title", () => {
  test("Enter stores the new name as one step that can be undone", () => {
    expect(title.contentEditable).toBe("true");
    title.textContent = "  Sign   in ";
    press("Enter");
    expect(editor.doc.root[0].name).toBe("Sign in");
    expect(editor.titleEditingId).toBeNull();
    editor.undo();
    expect(editor.doc.root[0].name).toBe("Login");
  });

  test("Escape and an empty title keep the name", () => {
    title.textContent = "Half typed";
    press("Escape");
    expect(editor.doc.root[0].name).toBe("Login");
    enterTitleEdit(editor, editor.doc.root[0].id);
    title.textContent = " ";
    press("Enter");
    expect(editor.doc.root[0].name).toBe("Login");
  });
});

test("the badges of a text are neither edited nor read as its words", () => {
  const text = createNode("text", { name: "Pay", text: "Pay" });
  editor.doc.root.push(text);
  document
    .getElementById("world")!
    .insertAdjacentHTML("beforeend", `<div data-id="${text.id}">Pay<span class="link-badge">→ Done</span><span class="track-badge">R-1</span></div>`);
  enterTextEdit(editor, text.id);
  const element = document.querySelector<HTMLElement>(`[data-id="${text.id}"]`)!;
  expect(element.textContent).toBe("Pay");
  element.textContent = "Pay now";
  element.dispatchEvent(new window.Event("blur") as unknown as Event);
  expect(editor.doc.root[1].text).toBe("Pay now");
  expect(element.querySelectorAll(".link-badge, .track-badge")).toHaveLength(2);
});
