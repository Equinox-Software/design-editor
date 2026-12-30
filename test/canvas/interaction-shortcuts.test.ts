import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";
import { Editor, type Tool } from "../../src/core/editing/state.ts";
import { pickLayer } from "../../src/canvas/input/pick-layer.ts";
import { commitTextEdit } from "../../src/canvas/editing/text-editing.ts";
import { zoomAt } from "../../src/canvas/zoom.ts";
import { findNode } from "../../src/core/design/tree.ts";
import { linkOf } from "../../src/core/flow/links.ts";

const { attachInteractions } = await import("../../src/canvas/input/interaction.ts");

function setup(design: DesignDoc = sampleDoc()) {
  const window = new Window({ url: "http://localhost:3000/" });
  (globalThis as unknown as { document: Document }).document = window.document;
  (globalThis as unknown as { window: unknown }).window = window;
  (globalThis as unknown as { Event: unknown }).Event = window.Event;
  (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = window.CustomEvent;
  (globalThis as unknown as { PointerEvent: unknown }).PointerEvent = (window as unknown as { PointerEvent?: unknown }).PointerEvent ?? window.MouseEvent;
  const doc = window.document;
  const viewport = doc.createElement("div") as unknown as HTMLElement;
  doc.body.appendChild(viewport);
  const editor = new Editor(design);
  const calls: Record<string, number> = {};
  const toasts: string[] = [];
  const navigations: Array<{ screen: string; state?: string }> = [];
  const contexts: Array<{ x: number; y: number }> = [];
  const hook = (name: string) => () => {
    calls[name] = (calls[name] ?? 0) + 1;
  };
  const hooks = {
    focusAgent: hook("focusAgent"),
    save: hook("save"),
    open: hook("open"),
    shortcuts: hook("shortcuts"),
    preview: hook("preview"),
    fit: hook("fit"),
    fitSelection: hook("fitSelection"),
    palette: hook("palette"),
    find: hook("find"),
    component: hook("component"),
    togglePanels: hook("togglePanels"),
    tag: hook("tag"),
    openDesign: hook("openDesign"),
    contextMenu: (x: number, y: number) => contexts.push({ x, y }),
    toast: (message: string) => toasts.push(message),
    zoomIn: hook("zoomIn"),
    zoomOut: hook("zoomOut"),
    navigate: (screen: string, state?: string) => navigations.push({ screen, state }),
  };
  attachInteractions(editor, viewport, hooks);
  const key = (key: string, options: Record<string, unknown> = {}, target?: EventTarget): void => {
    const event = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
    (target ?? window).dispatchEvent(event);
  };
  const keyEvent = (key: string, options: Record<string, unknown> = {}, target?: EventTarget): Event => {
    const event = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
    (target ?? window).dispatchEvent(event);
    return event;
  };
  const keyup = (key: string, options: Record<string, unknown> = {}): void => {
    window.dispatchEvent(new window.KeyboardEvent("keyup", { key, bubbles: true, ...options }));
  };
  const pointer = (type: string, init: Record<string, unknown> = {}): Event => {
    const Ctor = (globalThis as unknown as { PointerEvent: new (type: string, init?: unknown) => Event }).PointerEvent;
    return new Ctor(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, ...init });
  };
  return { window, doc, viewport, editor, hooks, calls, toasts, navigations, contexts, key, keyEvent, keyup, pointer };
}

function sampleDoc(): DesignDoc {
  const doc = createDoc("shortcuts");
  const home = createNode("frame", { name: "Home", w: 200, h: 150 });
  const a = createNode("rect", { name: "A", x: 0, y: 0, w: 40, h: 40 });
  const b = createNode("rect", { name: "B", x: 0, y: 30, w: 40, h: 40 });
  const label = createNode("text", { name: "Title", text: "Hi", x: 60, y: 10, w: 100, h: 20 });
  const linked = createNode("rect", { name: "Go", x: 100, y: 90, w: 60, h: 30, link: { screen: "Home", state: "error" } });
  home.children.push(a, b, label, linked);
  const second = createNode("frame", { name: "Second", x: 300, y: 0, w: 100, h: 100, screen: { state: "error" } });
  doc.root.push(home, second);
  return doc;
}

describe("the canvas without a pointer", () => {
  test("Enter goes in, Tab goes on, Shift+Enter goes out", () => {
    const { editor, key } = setup();
    const name = (): string | undefined => findNode(editor.doc.root, editor.selectedIds()[0])?.name;
    key("Enter");
    expect(name()).toBe("Home");
    key("Enter");
    expect(name()).toBe("A");
    key("Tab");
    expect(name()).toBe("B");
    key("Tab", { shiftKey: true });
    key("Tab", { shiftKey: true });
    expect(name()).toBe("Go");
    key("Enter", { shiftKey: true });
    expect(name()).toBe("Home");
    key("Tab");
    expect(name()).toBe("Second");
  });

  test("Tab leaves the canvas once nothing is selected", () => {
    const { editor, key, keyEvent } = setup();
    key("Enter");
    expect(keyEvent("Tab").defaultPrevented).toBe(true);
    editor.clearSelection();
    expect(keyEvent("Tab").defaultPrevented).toBe(false);
  });

  test("a tool places its layer with Enter", () => {
    const { editor, key } = setup();
    const before = editor.doc.root.length;
    key("Enter");
    key("f");
    key("Enter");
    expect(editor.doc.root.length + editor.doc.root[0].children.length).toBe(before + 4 + 1);
    expect(editor.tool).toBe("select");
  });

  test("a held arrow key is one step of the history", () => {
    const { editor, key, keyup } = setup();
    const { id } = editor.doc.root[0].children[0];
    const x = () => findNode(editor.doc.root, id)!.x;
    editor.select([id]);
    key("ArrowRight");
    for (let step = 0; step < 5; step += 1) key("ArrowRight", { repeat: true });
    expect([x(), editor.isPending()]).toEqual([6, true]);
    keyup("ArrowRight");
    expect(editor.isPending()).toBe(false);
    editor.undo();
    expect(x()).toBe(1);
    editor.undo();
    expect(x()).toBe(0);
  });

  test("resizes, hides and locks the selection", () => {
    const { editor, key } = setup();
    const a = editor.doc.root[0].children[0].id;
    const node = () => findNode(editor.doc.root, a)!;
    editor.select([a]);
    key("ArrowRight", { ctrlKey: true });
    key("ArrowUp", { ctrlKey: true, shiftKey: true });
    expect([node().w, node().h]).toEqual([41, 30]);
    key("H", { ctrlKey: true, shiftKey: true });
    expect(node().visible).toBe(false);
    key("H", { ctrlKey: true, shiftKey: true });
    key("L", { ctrlKey: true, shiftKey: true });
    expect([node().visible, node().locked]).toEqual([true, true]);
    key("ArrowRight", { ctrlKey: true });
    expect(node().w).toBe(41);
  });

  test("keys do not reach the canvas while another view is open", () => {
    const { doc, editor, key, calls } = setup();
    const stage = doc.createElement("div");
    stage.id = "stage";
    stage.dataset.view = "screens";
    doc.body.append(stage);
    const { length } = editor.doc.root;
    editor.select([editor.doc.root[0].id]);
    key("Delete");
    key("r");
    expect([editor.doc.root.length, editor.tool]).toEqual([length, "select"]);
    key("p");
    key("k", { ctrlKey: true });
    expect([calls.preview, calls.palette]).toEqual([1, 1]);
  });

  test("a control the keyboard is on keeps Enter and Space", () => {
    const { doc, editor, keyEvent } = setup();
    const button = doc.createElement("button");
    doc.body.append(button);
    Object.assign(button, { matches: () => true });
    expect(keyEvent(" ", { code: "Space" }, button).defaultPrevented).toBe(false);
    keyEvent("Enter", {}, button);
    expect(editor.selection.size).toBe(0);
  });
});

describe("canvas keyboard shortcuts", () => {
  test("tool keys switch tools and Escape resets them", () => {
    const { editor, key } = setup();
    const tools: Array<[string, Tool]> = [
      ["h", "hand"],
      ["f", "frame"],
      ["r", "rect"],
      ["o", "ellipse"],
      ["t", "text"],
      ["i", "icon"],
      ["m", "image"],
      ["c", "comment"],
    ];
    for (const [shortcut, tool] of tools) {
      key(shortcut);
      expect(editor.tool).toBe(tool);
    }
    key("Escape");
    expect(editor.tool).toBe("select");
    key("v");
    expect(editor.tool).toBe("select");
  });

  test("L only starts link mode when something is selected", () => {
    const { editor, key } = setup();
    key("l");
    expect(editor.tool).toBe("select");
    const a = editor.doc.root[0].children[0];
    editor.select([a.id]);
    key("l");
    expect(editor.tool).toBe("link");
  });

  test("view actions call their hooks and zoom shortcuts work", () => {
    const { editor, key, calls } = setup();
    key("p");
    expect(calls.preview).toBe(1);
    key("\\");
    expect(calls.togglePanels).toBe(1);
    key("2");
    expect(calls.fitSelection).toBe(1);
    key("1");
    expect(editor.view.zoom).toBe(1);
    key("0");
    expect(calls.fit).toBe(1);
    key("?");
    expect(calls.shortcuts).toBe(1);
    key("+");
    expect(calls.zoomIn).toBe(1);
    key("-");
    expect(calls.zoomOut).toBe(1);
    key("=", { ctrlKey: true });
    expect(calls.zoomIn).toBe(2);
    key("k", { ctrlKey: true });
    expect(calls.palette).toBe(1);
    key("k", { ctrlKey: true, shiftKey: true });
    expect(calls.component).toBe(1);
    key("f", { ctrlKey: true });
    expect(calls.find).toBe(1);
    key("j", { ctrlKey: true });
    expect(calls.focusAgent).toBe(1);
    key("o", { ctrlKey: true });
    expect(calls.open).toBe(1);
  });

  test("save works even while typing in a field", () => {
    const { doc, calls, keyEvent, key } = setup();
    const input = doc.createElement("input");
    doc.body.appendChild(input);
    const event = keyEvent("s", { ctrlKey: true }, input);
    expect(calls.save).toBe(1);
    expect(event.defaultPrevented).toBe(true);
    key("r", {}, input);
    // Regular shortcuts are ignored while typing.
    expect(calls.save).toBe(1);
  });

  test("typing in a field or editable content suppresses canvas shortcuts", () => {
    const { doc, editor, key } = setup();
    const input = doc.createElement("input");
    const area = doc.createElement("textarea");
    const editable = doc.createElement("div");
    editable.setAttribute("contenteditable", "true");
    doc.body.append(input, area, editable);
    const a = editor.doc.root[0].children[0];
    editor.select([a.id]);
    for (const target of [input, area, editable]) key("r", {}, target);
    expect(editor.tool).toBe("select");
    key("ArrowRight", {}, input);
    expect(a.x).toBe(0);
  });

  test("undo, redo, duplicate, select all and delete work from the keyboard", () => {
    const { editor, key } = setup();
    const a = editor.doc.root[0].children[0];
    editor.select([a.id]);
    editor.update((doc) => {
      findNode(doc.root, a.id)!.x = 25;
    });
    key("z", { ctrlKey: true });
    expect(findNode(editor.doc.root, a.id)?.x).toBe(0);
    key("z", { ctrlKey: true, shiftKey: true });
    expect(findNode(editor.doc.root, a.id)?.x).toBe(25);
    key("z", { ctrlKey: true });
    key("y", { ctrlKey: true });
    expect(findNode(editor.doc.root, a.id)?.x).toBe(25);

    key("a", { ctrlKey: true });
    expect(editor.selectedIds()).toHaveLength(2);
    editor.select([a.id]);
    key("d", { ctrlKey: true });
    expect(editor.doc.root[0].children.filter((child) => child.name === "A")).toHaveLength(2);
    key("Delete");
    expect(editor.doc.root[0].children.filter((child) => child.name === "A")).toHaveLength(1);
    editor.select([editor.doc.root[0].children.at(-1)!.id]);
    key("Backspace");
    expect(editor.selectedIds()).toEqual([]);
  });

  test("group, ungroup and reorder shortcuts act on the selection", () => {
    const { editor, key } = setup();
    const [a, b] = editor.doc.root[0].children;
    editor.select([a.id, b.id]);
    key("g", { ctrlKey: true });
    const selected = editor.selectedIds()[0];
    expect(findNode(editor.doc.root, selected)?.type).toBe("frame");
    expect(findNode(editor.doc.root, selected)?.children).toHaveLength(2);
    key("g", { ctrlKey: true, shiftKey: true });
    expect(findNode(editor.doc.root, selected)).toBeNull();

    const children = editor.doc.root[0].children;
    const moved = children[0].id;
    editor.select([moved]);
    key("]", { ctrlKey: true });
    expect(editor.doc.root[0].children[1].id).toBe(moved);
    key("[", { ctrlKey: true });
    expect(editor.doc.root[0].children[0].id).toBe(moved);
  });

  test("arrow keys nudge by 1px and Shift by 10px", () => {
    const { editor, key } = setup();
    const a = editor.doc.root[0].children[0];
    editor.select([a.id]);
    key("ArrowRight");
    key("ArrowDown");
    expect(a).toMatchObject({ x: 1, y: 1 });
    key("ArrowLeft", { shiftKey: true });
    key("ArrowUp", { shiftKey: true });
    expect(a).toMatchObject({ x: -9, y: -9 });
  });

  test("Enter edits text, follows links and Escape clears selection", () => {
    const { editor, doc, key, navigations } = setup();
    const label = editor.doc.root[0].children[2];
    const world = doc.createElement("div");
    world.id = "world";
    const element = doc.createElement("div");
    element.dataset.id = label.id;
    element.textContent = label.text;
    world.appendChild(element);
    doc.body.appendChild(world);
    editor.select([label.id]);
    key("Enter");
    expect(editor.editingId).toBe(label.id);
    expect(element.getAttribute("contenteditable")).toBe("true");
    editor.editingId = null;

    const linked = editor.doc.root[0].children[3];
    editor.select([linked.id]);
    key("Enter");
    expect(navigations).toEqual([{ screen: "Home", state: "error" }]);

    key("Escape");
    expect(editor.selectedIds()).toEqual([]);
  });

  test("read-only mode only allows viewing shortcuts", () => {
    const { editor, key, calls } = setup();
    editor.readOnly = true;
    editor.view.zoom = 2;
    key("p");
    key("0");
    key("2");
    key("+");
    key("-");
    key("1");
    expect(calls.preview).toBe(1);
    expect(calls.fit).toBe(1);
    expect(calls.fitSelection).toBe(1);
    expect(calls.zoomIn).toBe(1);
    expect(calls.zoomOut).toBe(1);
    expect(editor.view.zoom).toBe(1);
    const a = editor.doc.root[0].children[0];
    editor.select([a.id]);
    key("ArrowRight");
    expect(a.x).toBe(0);
    key("Delete");
    expect(findNode(editor.doc.root, a.id)).not.toBeNull();
  });

  test("Space+drag pans the camera and dragging empty canvas selects inside a marquee", () => {
    const { editor, viewport, pointer, key, keyup, window } = setup();
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    key(" ", { code: "Space" });
    expect(viewport.classList.contains("can-pan")).toBe(true);
    viewport.dispatchEvent(pointer("pointerdown", { clientX: 50, clientY: 50 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 70, clientY: 90 }));
    window.dispatchEvent(pointer("pointerup", { clientX: 70, clientY: 90 }));
    expect(editor.view).toMatchObject({ panX: 20, panY: 40 });
    keyup(" ", { code: "Space" });
    expect(viewport.classList.contains("can-pan")).toBe(false);

    editor.view = { zoom: 1, panX: 0, panY: 0 };
    // Marquee from empty canvas captures the second screen only.
    viewport.dispatchEvent(pointer("pointerdown", { clientX: 250, clientY: 160 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 350, clientY: 50 }));
    window.dispatchEvent(pointer("pointerup", { clientX: 350, clientY: 50 }));
    expect(editor.selectedIds()).toEqual([editor.doc.root[1].id]);
  });

  test("wheel pans, Ctrl+wheel zooms at the pointer", () => {
    const { editor, viewport, window } = setup();
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    const wheel = (init: Record<string, unknown>) => {
      const event = new window.Event("wheel", { bubbles: true, cancelable: true });
      for (const [name, value] of Object.entries({ deltaX: 0, deltaY: 0, ctrlKey: false, metaKey: false, clientX: 0, clientY: 0, ...init })) {
        Object.defineProperty(event, name, { value, configurable: true });
      }
      viewport.dispatchEvent(event);
      return event;
    };
    const pan = wheel({ deltaX: 15, deltaY: -25 });
    expect(pan.defaultPrevented).toBe(true);
    expect(editor.view).toMatchObject({ panX: -15, panY: 25 });
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    wheel({ deltaY: -100, ctrlKey: true, clientX: 100, clientY: 100 });
    expect(editor.view.zoom).toBeGreaterThan(1);
    const worldX = (100 - editor.view.panX) / editor.view.zoom;
    expect(worldX).toBeCloseTo(100, 5);
  });

  test("shape tools drag out frames, rects and ellipses", () => {
    const { editor, viewport, pointer, window } = setup();
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    editor.tool = "rect";
    viewport.dispatchEvent(pointer("pointerdown", { clientX: 10, clientY: 20 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 80, clientY: 100 }));
    window.dispatchEvent(pointer("pointerup", { clientX: 80, clientY: 100 }));
    const rect = findNode(editor.doc.root, editor.selectedIds()[0])!;
    expect(rect).toMatchObject({ type: "rect", x: 10, y: 20, w: 70, h: 80 });
    expect<Tool>(editor.tool).toBe("select");

    editor.tool = "ellipse";
    viewport.dispatchEvent(pointer("pointerdown", { clientX: 120, clientY: 10 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 150, clientY: 40 }));
    window.dispatchEvent(pointer("pointerup", { clientX: 150, clientY: 40 }));
    expect(findNode(editor.doc.root, editor.selectedIds()[0])).toMatchObject({ type: "ellipse", x: 120, y: 10, w: 30, h: 30 });
  });

  test("link mode links the selected layer to the clicked screen and its state", () => {
    const { editor, viewport, pointer, key } = setup();
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    const a = editor.doc.root[0].children[0];
    editor.select([a.id]);
    key("l");
    expect(editor.tool).toBe("link");
    // Click inside the second root frame (x 300..400).
    viewport.dispatchEvent(pointer("pointerdown", { clientX: 350, clientY: 50 }));
    expect(linkOf(findNode(editor.doc.root, a.id)!)).toEqual({ screen: "Second", state: "error" });
    expect(editor.tool).toBe("select");
  });

  test("comment tool reports a click position for the composer", () => {
    const { editor, viewport, pointer, window } = setup();
    editor.view = { zoom: 2, panX: 10, panY: 20 };
    editor.tool = "comment";
    const events: Array<{ screenX: number; screenY: number; worldX: number; worldY: number }> = [];
    window.addEventListener("editor:comment-request", (event) => events.push((event as CustomEvent).detail));
    viewport.dispatchEvent(pointer("pointerdown", { clientX: 50, clientY: 70 }));
    expect(events).toEqual([{ screenX: 50, screenY: 70, worldX: 20, worldY: 25 }]);
  });

  test("resizing a selected layer updates its box and measurements", () => {
    const { editor, doc, viewport, pointer, window } = setup();
    editor.view = { zoom: 1, panX: 0, panY: 0 };
    const a = editor.doc.root[0].children[0];
    editor.select([a.id]);
    const handle = doc.createElement("div");
    handle.className = "handle handle-se";
    handle.dataset.handle = "se";
    handle.dataset.id = a.id;
    (viewport as unknown as { appendChild(node: unknown): void }).appendChild(handle);
    handle.dispatchEvent(pointer("pointerdown", { clientX: 40, clientY: 40 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 90, clientY: 85 }));
    // The bottom edge catches the linked layer's top edge at y=90.
    expect(a).toMatchObject({ w: 90, h: 90 });
    expect(editor.dragReadout).toMatchObject({ w: 90, h: 90 });
    expect(editor.guides.some((guide) => guide.axis === "y" && guide.at === 90)).toBe(true);
    window.dispatchEvent(pointer("pointerup", { clientX: 90, clientY: 85 }));
    expect(editor.dragReadout).toBeNull();
  });
});

describe("helper interactions", () => {
  test("pickLayer picks the whole control, deep picks its label", () => {
    const { editor } = setup();
    const button = createNode("frame", { name: "Button", w: 120, h: 40, fill: "#112233", component: "button" });
    const label = createNode("text", { name: "Label", text: "Go", w: 100, h: 20, x: 10, y: 10 });
    button.children.push(label);
    editor.doc.root.push(button);
    const entries = editor.layout();
    expect(pickLayer(editor, entries.get(label.id)!)?.node.id).toBe(button.id);
    expect(pickLayer(editor, entries.get(label.id)!, true)?.node.id).toBe(label.id);
    editor.select([label.id]);
    expect(pickLayer(editor, entries.get(label.id)!)?.node.id).toBe(label.id);
  });

  test("commitTextEdit stores plain text, clears runs and adjusts the box height", () => {
    const { editor, doc } = setup();
    const label = editor.doc.root[0].children[2];
    label.runs = [{ text: "Hi", bold: true }];
    const world = doc.createElement("div");
    world.id = "world";
    const element = doc.createElement("div");
    element.dataset.id = label.id;
    element.textContent = "Edited copy";
    Object.defineProperty(element, "scrollHeight", { value: 30, configurable: true });
    world.appendChild(element);
    doc.body.appendChild(world);
    editor.editingId = label.id;
    commitTextEdit(editor, label.id);
    expect(label.text).toBe("Edited copy");
    expect(label.runs).toBeUndefined();
    expect(label.name).toBe("Edited copy");
    expect(label.h).toBeGreaterThanOrEqual(30);
    expect(editor.editingId).toBeNull();
  });

  test("zoomAt keeps the world point under the screen point fixed and clamps", () => {
    const { editor } = setup();
    editor.view = { zoom: 1, panX: 10, panY: 20 };
    zoomAt(editor, 2, 110, 120); // screen (110,120) = world (100,100)
    expect(editor.view.zoom).toBe(2);
    expect((110 - editor.view.panX) / editor.view.zoom).toBeCloseTo(100, 5);
    expect((120 - editor.view.panY) / editor.view.zoom).toBeCloseTo(100, 5);
    zoomAt(editor, 100, 0, 0);
    expect(editor.view.zoom).toBe(4);
    zoomAt(editor, 0.00001, 0, 0);
    expect(editor.view.zoom).toBe(0.05);
  });
});
