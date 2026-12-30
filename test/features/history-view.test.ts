import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { compareDesigns } from "../../src/core/editing/compare.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import type { HistoryEntry } from "../../src/api/projects.ts";
import { Editor } from "../../src/core/editing/state.ts";

const window = new Window();
Object.assign(globalThis, { window, document: window.document });
const { changeLines } = await import("../../src/features/versions/comparison-words.ts");
const { createHistoryView } = await import("../../src/features/versions/history-view.ts");

const design = (extra = "", text = "Pay", accent = "#4f6bf0"): string =>
  `name "Shop"\n\ntoken accent ${accent}\n\nframe "Cart" 0 0 320 480 {\n  text "${text}" 24 24 200 20 {\n    size 14 400\n  }\n}\n${extra}`;
const HELP = '\nframe "Help" 400 0 320 480 {\n}\n';
const lines = (before: string, after: string): string[] => changeLines(compareDesigns(parseDesign(before), parseDesign(after)));

describe("what a version changed", () => {
  test("names new and removed screens first", () => {
    expect(lines(design(), design(HELP, "Buy"))).toEqual(["New screen Help", 'Cart › Buy: name "Pay" → "Buy", text "Pay" → "Buy"']);
    expect(lines(design(HELP), design())).toEqual(["Removed screen Help"]);
  });

  test("names colors", () => {
    expect(lines(design(), design("", "Pay", "#000000"))[0]).toMatch(/^Color accent: #4f6bf0 → #000000$/i);
  });

  test("notices tasks and requirements", () => {
    expect(lines(design(), design().replace("size 14 400", 'size 14 400\n    task "Shorter"\n    tracks "SHOP-1"'))).toEqual([
      "Cart › Pay: task changed, requirements changed",
    ]);
  });
});

describe("the History tab", () => {
  const entry = (hash: string, subject: string): HistoryEntry => ({
    hash: hash.repeat(8),
    short: hash.repeat(4),
    subject,
    author: "Somebody",
    date: "2026-06-01T12:00:00Z",
  });
  const versions: Record<string, string> = { ["b".repeat(8)]: design(HELP), ["a".repeat(8)]: design() };

  const setup = async () => {
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    Object.defineProperty(container, "offsetParent", { value: document.body });
    const editor = new Editor(parseDesign(design(HELP, "Newest")));
    editor.file = { project: "demo", path: "shop.slate", version: "1", saved: null };
    const notes: string[] = [];
    const request = (async (url: string) => {
      const hash = /history\/(\w+)\/file/.exec(url)?.[1];
      if (hash) return new Response(versions[hash]);
      return Response.json({ entries: [entry("b", "Add help"), entry("a", "Save shop.slate")] });
    }) as unknown as typeof fetch;
    const view = createHistoryView(editor, container, {
      toast: () => {},
      isDirty: () => true,
      save: async (note) => notes.push(note) > 0,
      compare: () => {},
      remote: async () => "git@github.com:acme/shop.git",
      request,
    });
    view.show();
    for (let tries = 0; tries < 200 && container.querySelectorAll(".history-changes").length < 2; tries += 1) await Bun.sleep(10);
    return { container, editor, notes };
  };

  test("lists the versions with what changed and a link to each", async () => {
    const { container } = await setup();
    const rows = [...container.querySelectorAll(".history-version")];
    expect(rows.map((row) => row.querySelector(".history-note")?.textContent)).toEqual(["Add help", "Saved"]);
    expect(rows.map((row) => row.querySelector(".history-changes")?.textContent)).toEqual(["New screen Help", "First version with 1 screen"]);
    expect(rows[0].querySelector("a")?.getAttribute("href")).toBe(`https://github.com/acme/shop/commit/${"b".repeat(8)}`);
  });

  test("brings a version back as a change that can be undone", async () => {
    const { container, editor } = await setup();
    [...container.querySelectorAll<HTMLButtonElement>('button[aria-label="Bring back"]')][1].click();
    await Bun.sleep(5);
    expect(editor.doc.root.map((node) => node.name)).toEqual(["Cart"]);
    editor.undo();
    expect(editor.doc.root).toHaveLength(2);
  });
});
