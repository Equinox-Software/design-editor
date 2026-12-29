import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { importImageFile, importImageFiles } from "../../src/canvas/image-import.ts";
import { createDoc, imageOf } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";

const window = new Window();
(globalThis as unknown as { File: typeof File }).File = window.File as unknown as typeof File;
(globalThis as unknown as { FileReader: typeof FileReader }).FileReader = window.FileReader as unknown as typeof FileReader;

const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";
const PNG_BYTES = Uint8Array.from(atob(PICTURE.split(",")[1]), (char) => char.charCodeAt(0));
const SIMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#FF0000"/><text x="4" y="20">Hi</text></svg>`;
const GRADIENT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="50"><defs><linearGradient id="g"/></defs><rect width="60" height="50" fill="url(#g)"/></svg>`;

function viewport(): HTMLElement {
  const element = window.document.createElement("div");
  Object.defineProperty(element, "clientWidth", { value: 800 });
  Object.defineProperty(element, "clientHeight", { value: 600 });
  return element as unknown as HTMLElement;
}

describe("pasted and dropped image files", () => {
  test("embeds a pasted PNG as an image layer", async () => {
    const editor = new Editor(createDoc("paste"));
    const file = new window.File([PNG_BYTES], "shot.png", { type: "image/png" });
    const result = await importImageFile(editor, viewport(), file as unknown as File);
    expect(result).toEqual({ ok: true });
    expect(editor.doc.root).toHaveLength(1);
    const node = editor.doc.root[0];
    expect(node).toMatchObject({ type: "image", name: "shot", w: 240, h: 160 });
    expect(node.image).toBe("shot.png");
    expect(imageOf(editor.doc, node)).toBe(PICTURE);
    expect(editor.selectedIds()).toEqual([node.id]);
  });

  test("imports an SVG as editable layers at the drop point", async () => {
    const editor = new Editor(createDoc("svg-drop"));
    const file = new window.File([SIMPLE_SVG], "icon.svg", { type: "image/svg+xml" });
    const result = await importImageFile(editor, viewport(), file as unknown as File, { x: 100, y: 80 });
    expect(result.ok).toBe(true);
    expect(result.message).toContain("editable layers");
    expect(editor.doc.root).toHaveLength(1);
    const frame = editor.doc.root[0];
    expect(frame).toMatchObject({ type: "frame", name: "icon", x: 80, y: 65, w: 40, h: 30 });
    expect(frame.children.map((child) => child.type)).toEqual(["rect", "text"]);
  });

  test("falls back to an image layer for an unsupported SVG and handles several files", async () => {
    const editor = new Editor(createDoc("drop-many"));
    const svg = new window.File([GRADIENT_SVG], "grad.svg", { type: "image/svg+xml" });
    const png = new window.File([PNG_BYTES], "one.png", { type: "image/png" });
    const result = await importImageFiles(editor, viewport(), [svg as unknown as File, png as unknown as File], { x: 200, y: 200 });
    expect(result.ok).toBe(true);
    expect(result.fallback).toBe(true);
    expect(editor.doc.root).toHaveLength(2);
    expect(editor.doc.root[0]).toMatchObject({ type: "image", name: "grad", x: 170, y: 175, w: 60, h: 50 });
    expect(editor.doc.root[1]).toMatchObject({ type: "image", name: "one", x: 98, y: 138, w: 240, h: 160 });
  });

  test("rejects non-image files", async () => {
    const editor = new Editor(createDoc("reject"));
    const file = new window.File(["hello"], "notes.txt", { type: "text/plain" });
    const result = await importImageFile(editor, viewport(), file as unknown as File);
    expect(result.ok).toBe(false);
    expect(editor.doc.root).toHaveLength(0);
  });
});
