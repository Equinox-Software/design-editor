import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { componentsFor } from "../../src/core/components/components.ts";
import { elementTypesFor } from "../../src/core/jsonforms/element-types.ts";
import { createDoc, createNode, type DesignNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import type { renderInspector } from "../../src/features/inspector/inspector.ts";
import { getLocale, type Locale, overwriteGetLocale } from "../../src/paraglide/runtime.js";

const window = new Window();
const names = ["document", "window", "CustomEvent", "Event", "HTMLInputElement", "HTMLTextAreaElement", "localStorage"] as const;
const before = names.map((name) => (globalThis as Record<string, unknown>)[name]);
let render: typeof renderInspector;
beforeAll(async () => {
  for (const name of names) (globalThis as Record<string, unknown>)[name] = name === "window" ? window : (window as unknown as Record<string, unknown>)[name];
  render = (await import("../../src/features/inspector/inspector.ts")).renderInspector;
});
afterAll(() => names.forEach((name, index) => ((globalThis as Record<string, unknown>)[name] = before[index])));

const TEXTS = ["aria-label", "title", "placeholder"] as const;

function textsIn(editor: Editor, locale: Locale): Set<string> {
  const usual = getLocale();
  overwriteGetLocale(() => locale);
  try {
    const card = window.document.createElement("div");
    render(editor, card);
    const own = [...card.querySelectorAll("*")].flatMap((element) => [
      ...[...element.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent ?? ""),
      ...TEXTS.map((name) => element.getAttribute(name) ?? ""),
    ]);
    return new Set(own.map((text) => text.trim()).filter((text) => /[a-z]{2}/i.test(text)));
  } finally {
    overwriteGetLocale(() => usual);
  }
}

/** What German calls the same, and what is named by the design, a framework or a format. */
const SAME = new Set([
  ...["Text", "Icon", "Link", "Layout", "Name", "Radius", "Slot", "Scope", "Auto", "auto", "ellipse", "Ellipse", "Tablet", "Desktop"],
  ...[
    "JSONForms",
    "Inter, sans-serif",
    "#/properties/query",
    '{"placeholder":"Search"}',
    '{"effect":"SHOW","condition":{"scope":"#/properties/x","schema":{}}}',
  ],
  ...["+ Button", "+ Dialog", "MuiTextField", ...elementTypesFor(createNode("text"), true), ...elementTypesFor(createNode("frame"), true)],
  ...[...componentsFor("mui"), ...componentsFor("egui")].map(({ label }) => label),
]);
const OWN = /^zz/i;

const untranslated = (editor: Editor): string[] => {
  const english = textsIn(editor, "en");
  return [...textsIn(editor, "de")].filter((text) => english.has(text) && !SAME.has(text) && !OWN.test(text));
};

function cardOf(node: DesignNode, others: DesignNode[] = [], isScreen = false): Editor {
  const design = createDoc("zz");
  const home = createNode("frame", { name: "zzHome", w: 320, h: 480, children: isScreen ? [] : [node] });
  design.root.push(...(isScreen ? [node] : [home]), ...others);
  const editor = new Editor(design);
  editor.select([node.id]);
  return editor;
}

const box = { x: 10, y: 20, w: 50, h: 40 };
const PICTURE = "data:image/svg+xml;base64,PHN2Zy8+";

describe("the edit card in German has no English text left", () => {
  const cards: Record<string, () => Editor> = {
    "a text": () => cardOf(createNode("text", { ...box, name: "zz", text: "zz", hideOn: ["phone"], tracks: ["ZZ-1"] })),
    "a text in parts": () => cardOf(createNode("text", { ...box, name: "zz", text: "zz", runs: [{ text: "zz" }] })),
    "an icon": () => cardOf(createNode("icon", { ...box, name: "zz" })),
    "an image": () => cardOf(createNode("image", { ...box, name: "zz" })),
    "a cropped image": () => cardOf(createNode("image", { ...box, name: "zz", image: PICTURE, imageCrop: { x: 0, y: 0, w: 0.5, h: 1 } })),
    "a rectangle": () => cardOf(createNode("rect", { ...box, name: "zz", sizing: { x: "hug", y: "fill" }, minW: 4 })),
    "an ellipse": () => cardOf(createNode("ellipse", { ...box, name: "zz", locked: true })),
    "a row": () => cardOf(createNode("frame", { ...box, name: "zz", stack: { dir: "row", gap: 4, pad: 4 } })),
    "a screen": () =>
      cardOf(createNode("frame", { name: "zz", screen: { id: "zz" } }), [createNode("frame", { name: "zzOther", screen: { id: "zzOther" } })], true),
    "a link": () => cardOf(createNode("rect", { ...box, name: "zz", link: { screen: "zzGone" } })),
    "a component the framework lacks": () => cardOf(createNode("rect", { ...box, name: "zz", component: "knob" })),
    "a form field": () => cardOf(createNode("frame", { ...box, name: "zz", jsonforms: { type: "Control", scope: "#/properties/zz" } })),
    "a form layout": () => cardOf(createNode("frame", { ...box, name: "zz", jsonforms: { type: "VerticalLayout" } })),
    "a main version": () =>
      cardOf(
        createNode("frame", {
          ...box,
          name: "zz",
          master: "zz",
          properties: (["text", "color", "boolean", "size", "image"] as const).map((type) => ({ name: `zz${type}`, type, part: "zzGone" })),
        }),
      ),
    "a copy": () =>
      cardOf(createNode("frame", { ...box, name: "zz", instance: "zzMain" }), [createNode("frame", { ...box, name: "zzMain", master: "zzMain" })]),
    "a slot": () => {
      const slot = createNode("frame", { ...box, name: "zz", slot: "zz" });
      const editor = cardOf(createNode("frame", { ...box, name: "zzMain", master: "zzMain", children: [slot] }));
      editor.select([slot.id]);
      return editor;
    },
    nothing: () => new Editor(createDoc("zz")),
    "several layers": () => {
      const parts = [1, 2, 3].map((x) => createNode("text", { ...box, x, name: "zz", text: "zz" }));
      const editor = cardOf(createNode("frame", { name: "zz", children: parts }));
      editor.select(parts.map(({ id }) => id));
      return editor;
    },
  };
  test.each(Object.entries(cards))("%s", (_, make) => {
    const editor = make();
    expect(textsIn(editor, "de").size).toBeGreaterThan(0);
    expect(untranslated(editor)).toEqual([]);
  });
});
