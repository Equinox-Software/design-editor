import { expect, test } from "bun:test";
import { stepTexts } from "../../src/app/base/step-texts.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { ENGLISH_STEPS } from "../../src/core/editing/step-texts.ts";
import { getLocale, type Locale, overwriteGetLocale } from "../../src/paraglide/runtime.js";

type AnyText = (value: unknown) => string;

function inLanguage<T>(locale: Locale, run: () => T): T {
  const usual = getLocale();
  overwriteGetLocale(() => locale);
  try {
    return run();
  } finally {
    overwriteGetLocale(() => usual);
  }
}

test("every undo step has the same English name as in the core, and another one in German", () => {
  for (const [kind, english] of Object.entries(ENGLISH_STEPS) as Array<[keyof typeof ENGLISH_STEPS, AnyText]>) {
    const translated = stepTexts[kind] as AnyText;
    for (const value of english.length === 0 ? [undefined] : [1, 3]) {
      expect(inLanguage("en", () => translated(value))).toBe(english(value));
      expect(inLanguage("de", () => translated(value))).not.toBe(english(value));
    }
  }
});

test("the history names what was done in the language of the interface", () => {
  const editor = new Editor(createDoc());
  editor.stepTexts = stepTexts;
  const labels = inLanguage("de", () => {
    editor.update((doc) => void doc.root.push(createNode("rect", { name: "Box" }), createNode("rect", { name: "Bar" })));
    editor.update((doc) => doc.root.forEach((node) => (node.x += 10)));
    return editor.history().map((step) => step.label);
  });
  expect(labels).toEqual(["Anfang", "2 Ebenen hinzugefügt", "2 Ebenen verschoben"]);
});
