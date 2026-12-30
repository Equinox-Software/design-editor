import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { glyphButton, showPageGlyphs } from "../../src/ui/glyphs.ts";

const before = globalThis.document;

beforeAll(() => {
  globalThis.document = new Window().document;
});

afterAll(() => {
  globalThis.document = before;
});

describe("icon buttons", () => {
  test("are square and keep their label as the name and the tooltip", () => {
    const copy = glyphButton("btn btn-outline btn-sm", "copy", "Copy", "Copy the settings", () => {});
    for (const name of ["btn", "btn-outline", "btn-sm", "btn-square"]) expect(copy.classList.contains(name)).toBe(true);
    expect(copy.textContent).toBe("");
    expect(copy.getAttribute("aria-label")).toBe("Copy");
    expect(copy.title).toBe("Copy the settings");
  });

  test("of the page take their name from the translated text", () => {
    document.body.innerHTML = '<button class="btn" data-glyph="import">In Leinwand importieren</button>';
    showPageGlyphs(document);
    const button = document.querySelector("button")!;
    expect(button.querySelector("svg")).not.toBeNull();
    expect(button.getAttribute("aria-label")).toBe("In Leinwand importieren");
    expect(button.title).toBe("In Leinwand importieren");
  });
});
