import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { Editor } from "../../src/core/editing/state.ts";
import { randomDesign } from "../random-design.ts";

const window = new Window({ url: "https://slate.example/app/?viewport=old" });
const copied: string[] = [];
let isClipboardOpen = true;
const clipboard = {
  writeText: async (text: string): Promise<void> => {
    if (!isClipboardOpen) throw new Error("not allowed");
    copied.push(text);
  },
};
for (const [name, value] of Object.entries({ window, document: window.document, location: window.location, history: window.history, navigator: { clipboard } }))
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const toasts = document.body.appendChild(document.createElement("div"));
toasts.id = "toast";
const { linkedDesign, unpackDesign } = await import("../../src/app/base/design-link.ts");
const { shareLink } = await import("../../src/app/sharing/share-link.ts");
const { openShareOptions } = await import("../../src/app/sharing/share-options.ts");

const design = createDoc("Übersicht 🛋️");
design.root.push(createNode("frame", { name: "Home", w: 300, h: 500 }), createNode("frame", { name: "Cart", x: 400, w: 300, h: 500 }));
design.comments = [{ id: "c1", x: 1, y: 2, text: "Only for us", author: "Ann", resolved: false, replies: [] }];

const opened = async (address: string): Promise<string> => unpackDesign(linkedDesign(new URL(address).hash)!);

beforeEach(() => {
  copied.length = 0;
  isClipboardOpen = true;
});

describe("share links", () => {
  test("carry the whole design, letters of any language included", async () => {
    await shareLink(design);
    expect(await opened(copied[0])).toBe(serializeDesign(design));
    expect(location.href).toBe(copied[0]);
  });

  test("hold for any design, in letters an address may contain", async () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const text = serializeDesign(randomDesign(seed));
      await shareLink(parseDesign(text));
      const address = copied.at(-1)!;
      expect(new URL(address).hash).toMatch(/^#design=[\w-]+$/);
      expect(await opened(address)).toBe(text);
    }
  });

  test("say how the design opens, and forget what an earlier link said", async () => {
    await shareLink(design, { review: true, play: true, viewport: "phone" });
    expect(Object.fromEntries(new URL(copied[0]).searchParams)).toEqual({ view: "review", play: "1", viewport: "phone" });
    await shareLink(design);
    expect(new URL(copied[1]).search).toBe("");
  });

  test("stay in the address bar when the clipboard is closed", async () => {
    isClipboardOpen = false;
    await shareLink(design, { review: true });
    expect(copied).toEqual([]);
    expect(await opened(location.href)).toBe(serializeDesign(design));
  });

  test("an address without a design holds none", () => {
    expect(linkedDesign("")).toBeNull();
    expect(linkedDesign("#other")).toBeNull();
  });
});

test("the options of the dialog end up in the link", async () => {
  openShareOptions(new Editor(design));
  const dialog = document.querySelector<HTMLDialogElement>("dialog.share-dialog")!;
  const [comments, review] = dialog.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
  comments.checked = false;
  review.checked = true;
  dialog.querySelector("select")!.value = design.root[1].id;
  dialog.querySelector("form")!.dispatchEvent(new window.Event("submit", { cancelable: true }));
  for (let tries = 0; copied.length === 0 && tries < 100; tries += 1) await Bun.sleep(5);
  expect(new URL(copied[0]).searchParams.get("view")).toBe("review");
  const shared = parseDesign(await opened(copied[0]));
  expect(shared.comments ?? []).toEqual([]);
  expect(shared.root.map((frame) => frame.screen?.start ?? false)).toEqual([false, true]);
  expect(design.comments).toHaveLength(1);
});
