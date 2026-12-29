import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createDoc, createNode } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";

const window = new Window();
(globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { Event: unknown }).Event = window.Event;
(globalThis as unknown as { PointerEvent: unknown }).PointerEvent = (window as unknown as { PointerEvent?: unknown }).PointerEvent ?? window.MouseEvent;
const doc = window.document as unknown as Document;
const { attachInteractions } = await import("../../src/canvas/interaction.ts");

function hooks() {
  return {
    focusAgent() {},
    save() {},
    open() {},
    shortcuts() {},
    preview() {},
    fit() {},
    fitSelection() {},
    palette() {},
    find() {},
    component() {},
    togglePanels() {},
    contextMenu() {},
    toast() {},
    zoomIn() {},
    zoomOut() {},
    navigate() {},
  };
}
function pointer(type: string, init: Record<string, unknown> = {}): Event {
  const Ctor = (globalThis as unknown as { PointerEvent: new (type: string, init?: unknown) => Event }).PointerEvent;
  return new Ctor(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, ...init });
}

describe("canvas drag interactions", () => {
  test("moving reports measurements and drag readout, then clears them", () => {
    const design = createDoc("drag");
    const a = createNode("rect", { name: "A", x: 0, y: 0, w: 100, h: 100 });
    const b = createNode("rect", { name: "B", x: 160, y: 0, w: 60, h: 100 });
    design.root.push(a, b);
    const editor = new Editor(design);
    const viewport = doc.createElement("div") as unknown as HTMLElement;
    doc.body.appendChild(viewport as unknown as Node);
    attachInteractions(editor, viewport, hooks());
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    editor.select([a.id]);

    viewport.dispatchEvent(pointer("pointerdown", { clientX: 20, clientY: 20 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 40, clientY: 20 }));
    // A moved by dx=20; its right edge is at 120, 40 px left of B at 160.
    expect(editor.dragReadout).toMatchObject({ w: 100, h: 100 });
    expect(editor.measurements.some((m) => m.axis === "x" && m.label === "40")).toBe(true);
    window.dispatchEvent(pointer("pointerup", { clientX: 40, clientY: 20 }));
    expect(editor.dragReadout).toBeNull();
    expect(editor.measurements).toEqual([]);
    expect(a.x).toBe(20);
    expect(editor.canUndo()).toBe(true);
    viewport.remove();
  });

  test("dragging a crop handle changes the normalized crop", () => {
    const design = createDoc("crop");
    design.images = { img: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=" };
    const image = createNode("image", { name: "Hero", x: 0, y: 0, w: 200, h: 100, image: "img" });
    design.root.push(image);
    const editor = new Editor(design);
    const viewport = doc.createElement("div") as unknown as HTMLElement;
    doc.body.appendChild(viewport as unknown as Node);
    attachInteractions(editor, viewport, hooks());
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    editor.select([image.id]);
    editor.cropId = image.id;
    const handle = doc.createElement("div") as unknown as HTMLElement;
    handle.className = "crop-handle crop-handle-se";
    handle.dataset.cropHandle = "se";
    handle.dataset.id = image.id;
    viewport.appendChild(handle as unknown as Node);

    handle.dispatchEvent(pointer("pointerdown", { clientX: 200, clientY: 100 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 150, clientY: 50 }));
    expect(image.imageCrop).toEqual({ x: 0, y: 0, w: 0.75, h: 0.5 });
    window.dispatchEvent(pointer("pointerup", { clientX: 150, clientY: 50 }));
    expect(editor.canUndo()).toBe(true);
    viewport.remove();
  });
});
