import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { createInstance, mastersOf } from "../../src/core/components/instances.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { findNode } from "../../src/core/design/tree.ts";
import { svgDataUrl } from "../../src/exchange/image/svg-data-url.ts";

const window = new Window();
(globalThis as unknown as { document: Document }).document = window.document;
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { CustomEvent: unknown }).CustomEvent = window.CustomEvent;
(globalThis as unknown as { Event: unknown }).Event = window.Event;
const doc = window.document;
const { renderInspector } = await import("../../src/features/inspector/inspector.ts");

const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";
const SIMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect x="0" y="0" width="40" height="30" fill="#FF0000"/><text x="4" y="20" font-size="12" fill="#000">Hi</text></svg>`;

function div(): HTMLElement {
  return doc.createElement("div");
}
function refresh(editor: Editor, container: HTMLElement): void {
  renderInspector(editor, container);
}
function section(container: HTMLElement, title: string): HTMLElement | null {
  return (
    [...container.querySelectorAll<HTMLElement>(".insp-section")].find((entry) => entry.querySelector(".insp-section-title")?.textContent === title) ?? null
  );
}
function fieldByLabel(container: HTMLElement, label: string): HTMLElement | null {
  return (
    [...container.querySelectorAll<HTMLElement>(".field")].find((entry) =>
      [...entry.children].some((child) => child.tagName === "SPAN" && child.textContent === label),
    ) ?? null
  );
}
function changeInput(field: HTMLElement, value: string): void {
  const input = field.querySelector("input") as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new window.Event("change"));
}
function clickButton(container: HTMLElement, label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>("button")].find((entry) => entry.textContent === label);
  if (!button) throw new Error(`missing button ${label}`);
  button.click();
  return button;
}
function selectByLabel(container: HTMLElement, label: string): HTMLSelectElement {
  const select = container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
  if (!select) throw new Error(`missing select ${label}`);
  return select;
}
function changeSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new window.Event("change"));
}

describe("multi-selection shared inspector", () => {
  test("edits fill, radius, opacity and typography across the selection", () => {
    const design = createDoc("shared");
    const a = createNode("rect", { name: "A", fill: "#111111", radius: 2, opacity: 1 });
    const b = createNode("rect", { name: "B", fill: "#222222", radius: 4, opacity: 0.8 });
    const t1 = createNode("text", { name: "T1", text: "One", fontSize: 14 });
    const t2 = createNode("text", { name: "T2", text: "Two", fontSize: 18 });
    design.root.push(a, b, t1, t2);
    const editor = new Editor(design);
    editor.select([a.id, b.id, t1.id, t2.id]);
    const container = div();
    refresh(editor, container);
    const shared = section(container, "Shared")!;
    expect(shared).not.toBeNull();
    // Fill text field is the first text input in the shared section.
    const fillInput = shared.querySelector<HTMLInputElement>('input[type="text"]')!;
    fillInput.value = "#FF0000";
    fillInput.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Radius")!, "12");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Opacity")!, "50");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Size")!, "20");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Weight")!, "700");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Line height")!, "1.6");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Spacing")!, "2");

    expect([a.fill, b.fill, t1.fill, t2.fill]).toEqual(["#FF0000", "#FF0000", "#FF0000", "#FF0000"]);
    expect([a.radius, b.radius]).toEqual([12, 12]);
    expect([a.opacity, b.opacity]).toEqual([0.5, 0.5]);
    expect([t1.fontSize, t2.fontSize]).toEqual([20, 20]);
    expect([t1.fontWeight, t2.fontWeight]).toEqual([700, 700]);
    expect([t1.lineHeight, t2.lineHeight]).toEqual([1.6, 1.6]);
    expect([t1.letterSpacing, t2.letterSpacing]).toEqual([2, 2]);
  });
});

describe("stack and sizing inspector", () => {
  test("edits sizing, constraints, alignment, padding and clipping", () => {
    const design = createDoc("stack-insp");
    const child = createNode("rect", { name: "Child", w: 50, h: 30 });
    const frame = createNode("frame", { name: "Frame", w: 300, h: 200, stack: { dir: "row", gap: 8, pad: 16 }, children: [child] });
    design.root.push(frame);
    const editor = new Editor(design);
    editor.select([frame.id]);
    const container = div();
    refresh(editor, container);

    changeSelect(selectByLabel(container, "Width"), "fill");
    refresh(editor, container);
    changeSelect(selectByLabel(container, "Height"), "hug");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Min W")!, "100");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Max W")!, "280");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Min H")!, "40");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Max H")!, "180");
    refresh(editor, container);
    changeSelect(selectByLabel(container, "Align"), "center");
    refresh(editor, container);
    changeSelect(selectByLabel(container, "Justify"), "between");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Pad top")!, "24");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Pad left")!, "10");
    refresh(editor, container);

    expect(frame.sizing).toEqual({ x: "fill", y: "hug" });
    expect([frame.minW, frame.maxW, frame.minH, frame.maxH]).toEqual([100, 280, 40, 180]);
    expect(frame.stack).toMatchObject({ align: "center", justify: "between", padTop: 24, padLeft: 10 });
    // Setting an override back to the base padding removes it.
    changeInput(fieldByLabel(container, "Pad top")!, "16");
    refresh(editor, container);
    expect(frame.stack?.padTop).toBeUndefined();

    const clipField = fieldByLabel(container, "Clip content")!;
    const clipBox = clipField.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(clipBox.checked).toBe(true);
    clipBox.checked = false;
    clipBox.dispatchEvent(new window.Event("change"));
    expect(frame.clip).toBe(false);
  });
});

describe("typography and rich text inspector", () => {
  test("edits font family, line height, letter spacing and runs", () => {
    const design = createDoc("text-insp");
    const label = createNode("text", { name: "Label", text: "Hello", x: 10, y: 10, w: 120, h: 30 });
    design.root.push(label);
    const editor = new Editor(design);
    editor.select([label.id]);
    const container = div();
    refresh(editor, container);

    changeInput(fieldByLabel(container, "Font")!, "Georgia");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Line height")!, "1.8");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Letter spacing")!, "2.5");
    expect(label.fontFamily).toBe("Georgia");
    expect(label.lineHeight).toBe(1.8);
    expect(label.letterSpacing).toBe(2.5);

    clickButton(container, "Make rich text");
    refresh(editor, container);
    expect(label.runs).toEqual([{ text: "Hello" }]);
    expect(container.querySelector(".run-row")).not.toBeNull();
    const textInput = container.querySelector<HTMLInputElement>('.run-row input[aria-label="Run text"]')!;
    textInput.value = "Hi";
    textInput.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    const boldInput = container.querySelector<HTMLInputElement>('.run-row input[aria-label="Bold run"]')!;
    boldInput.checked = true;
    boldInput.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    const colorInput = container.querySelector<HTMLInputElement>(".run-color")!;
    colorInput.value = "#ff0000";
    colorInput.dispatchEvent(new window.Event("input"));
    refresh(editor, container);
    const linkInput = container.querySelector<HTMLInputElement>('.run-row input[aria-label="Run link"]')!;
    linkInput.value = "Home";
    linkInput.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    expect(label.runs).toEqual([{ text: "Hi", bold: true, color: "#ff0000", link: "Home" }]);
    expect(label.text).toBe("Hi");

    clickButton(container, "Add run");
    refresh(editor, container);
    expect(label.runs).toHaveLength(2);
    expect(label.text).toBe("HiText");
    clickButton(container, "Clear rich text");
    expect(label.runs).toBeUndefined();
    expect(label.text).toBe("HiText");
  });
});

describe("image inspector", () => {
  function imageEditor(): { editor: Editor; node: ReturnType<typeof createNode> } {
    const design = createDoc("image-insp");
    design.images = { "hero.png": PICTURE };
    const node = createNode("image", { name: "Hero", image: "hero.png", x: 10, y: 20, w: 240, h: 160 });
    design.root.push(node);
    const editor = new Editor(design);
    editor.select([node.id]);
    return { editor, node };
  }

  test("edits fit, focal point and crop, and toggles cropping on the canvas", () => {
    const { editor, node } = imageEditor();
    const container = div();
    refresh(editor, container);
    changeSelect(selectByLabel(container, "Fit"), "cover");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Focus X")!, "0.2");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Focus Y")!, "0.8");
    refresh(editor, container);
    expect(node).toMatchObject({ imageFit: "cover", imageFocus: { x: 0.2, y: 0.8 } });

    changeInput(fieldByLabel(container, "Crop X")!, "0.1");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Crop Y")!, "0.2");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Crop W")!, "0.5");
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Crop H")!, "0.6");
    refresh(editor, container);
    expect(node.imageCrop).toEqual({ x: 0.1, y: 0.2, w: 0.5, h: 0.6 });

    clickButton(container, "Crop on canvas");
    expect(editor.cropId).toBe(node.id);
    refresh(editor, container);
    expect(container.textContent).toContain("Done cropping");
    clickButton(container, "Reset crop");
    refresh(editor, container);
    expect(node.imageCrop).toBeUndefined();
  });

  test("converts an embedded SVG image into editable layers", () => {
    const design = createDoc("svg-convert");
    design.images = { "icon.svg": svgDataUrl(SIMPLE_SVG) };
    const node = createNode("image", { name: "Icon", image: "icon.svg", x: 50, y: 60, w: 40, h: 30 });
    design.root.push(node);
    const editor = new Editor(design);
    editor.select([node.id]);
    const container = div();
    refresh(editor, container);
    clickButton(container, "Convert to editable layers");
    expect(editor.doc.root).toHaveLength(1);
    const frame = editor.doc.root[0];
    expect(frame).toMatchObject({ type: "frame", name: "Icon", x: 50, y: 60, w: 40, h: 30 });
    expect(frame.children.map((child) => child.type)).toEqual(["rect", "text"]);
    expect(editor.selectedIds()).toEqual([frame.id]);
  });

  test("keeps the image and reports why when an SVG cannot be converted", () => {
    const design = createDoc("svg-fallback");
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><defs><linearGradient id="g"/></defs><rect width="40" height="40" fill="url(#g)"/></svg>`;
    design.images = { "grad.svg": svgDataUrl(source) };
    const node = createNode("image", { name: "Grad", image: "grad.svg", w: 40, h: 40 });
    design.root.push(node);
    const editor = new Editor(design);
    editor.select([node.id]);
    const container = div();
    refresh(editor, container);
    const messages: string[] = [];
    window.addEventListener("editor:toast", (event) => messages.push((event as CustomEvent<{ message: string }>).detail.message));
    clickButton(container, "Convert to editable layers");
    expect(editor.doc.root[0].type).toBe("image");
    expect(messages[0]).toContain("gradients");
  });
});

describe("component inspector", () => {
  test("master exposes properties and slot frames", () => {
    const design = createDoc("component-insp");
    const master = createNode("frame", { name: "Button", master: "Button", w: 120, h: 40 });
    const label = createNode("text", { name: "Label", text: "OK", w: 80, h: 20 });
    const slot = createNode("frame", { name: "Content", w: 40, h: 24 });
    master.children.push(label, slot);
    design.root.push(master);
    const editor = new Editor(design);
    const container = div();

    editor.select([master.id]);
    refresh(editor, container);
    clickButton(container, "Add property");
    refresh(editor, container);
    expect(master.properties).toHaveLength(1);
    expect(master.properties?.[0]).toMatchObject({ name: "label", type: "text", part: "Label", default: "OK" });

    const card = container.querySelector<HTMLElement>(".prop-card")!;
    const nameInput = card.querySelector<HTMLInputElement>('input[aria-label="Property name"]')!;
    nameInput.value = "title";
    nameInput.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    expect(master.properties?.[0].name).toBe("title");
    const defaultInput = container.querySelector<HTMLInputElement>('input[aria-label="Property default"]')!;
    defaultInput.value = "Go";
    defaultInput.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    expect(master.properties?.[0].default).toBe("Go");
    const typeSelect = container.querySelector<HTMLSelectElement>('select[aria-label="Property type"]')!;
    changeSelect(typeSelect, "size");
    refresh(editor, container);
    const optionsInput = container.querySelector<HTMLInputElement>('input[aria-label="Property options"]')!;
    optionsInput.value = "small, medium, large";
    optionsInput.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    expect(master.properties?.[0].type).toBe("size");
    expect(master.properties?.[0].options).toEqual(["small", "medium", "large"]);

    editor.select([slot.id]);
    refresh(editor, container);
    changeInput(fieldByLabel(container, "Slot name")!, "body");
    expect(slot.slot).toBe("body");
  });

  test("a copy shows controls for the master's properties", () => {
    const design = createDoc("copy-insp");
    const master = createNode("frame", { name: "Button", master: "Button", w: 140, h: 48, fill: "#112233" });
    master.children.push(createNode("text", { name: "Label", text: "OK", w: 80, h: 20 }));
    master.properties = [
      { name: "label", type: "text", part: "Label", default: "OK" },
      { name: "shown", type: "boolean", default: true },
      { name: "tone", type: "color", default: "#112233" },
      { name: "size", type: "size", part: "Label", field: "fontSize", default: "medium", options: ["small", "medium", "large"] },
    ];
    const copy = createInstance(master, { x: 200, y: 20 });
    design.root.push(master, copy);
    const editor = new Editor(design);
    editor.select([copy.id]);
    const container = div();
    refresh(editor, container);
    const properties = section(container, "Properties")!;
    expect(properties).not.toBeNull();

    changeInput(fieldByLabel(properties, "label")!, "Send");
    refresh(editor, container);
    expect(copy.props?.label).toBe("Send");
    expect(copy.children[0].text).toBe("Send");

    const shown = fieldByLabel(container, "shown")!.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    shown.checked = false;
    shown.dispatchEvent(new window.Event("change"));
    refresh(editor, container);
    expect(copy.props?.shown).toBe(false);
    expect(copy.visible).toBe(false);

    const sizeSelect = selectByLabel(container, "size");
    changeSelect(sizeSelect, "large");
    refresh(editor, container);
    expect(copy.props?.size).toBe("large");
    expect(copy.children[0].fontSize).toBe(24);

    // Renaming a property on the master carries the copy's value along.
    editor.select([master.id]);
    refresh(editor, container);
    const nameInput = container.querySelector<HTMLInputElement>('input[aria-label="Property name"]')!;
    nameInput.value = "caption";
    nameInput.dispatchEvent(new window.Event("change"));
    expect(copy.props?.caption).toBe("Send");
    expect(copy.props?.label).toBeUndefined();
    expect(findNode(editor.doc.root, mastersOf(editor.doc).get("Button")!.id)?.properties?.[0].name).toBe("caption");
  });
});
