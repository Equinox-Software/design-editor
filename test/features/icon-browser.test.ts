import { beforeEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { join } from "node:path";
import { createDoc } from "../../src/core/model.ts";
import type { IconRef } from "../../src/core/model.ts";
import { Editor } from "../../src/core/state.ts";
import { IconCatalog, parseIconSet } from "../../src/core/icons.ts";

function setupDom(): Document {
  const window = new Window();
  (globalThis as unknown as { document: Document }).document = window.document as unknown as Document;
  (globalThis as unknown as { window: unknown }).window = window;
  (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = window.CustomEvent;
  (globalThis as unknown as { Event: unknown }).Event = window.Event;
  return window.document as unknown as Document;
}
const doc = setupDom();
const { renderIconBrowser, resetIconBrowserState } = await import("../../src/features/icons/icon-browser.ts");

const materialIcons = parseIconSet(
  new TextDecoder().decode(Bun.gunzipSync(await Bun.file(join(import.meta.dir, "../..", "data", "icons-ic.json.gz")).bytes())),
);

const ICONIFY_ROUTES: Record<string, unknown> = {
  "https://api.iconify.design/collections": { mdi: { name: "Material Design Icons", total: 2, samples: ["home"] } },
  "https://api.iconify.design/collection?prefix=mdi": { prefix: "mdi", uncategorized: ["home", "cart"] },
  "https://api.iconify.design/mdi.json": {
    prefix: "mdi",
    width: 24,
    height: 24,
    icons: { home: { body: '<path d="M1 1"/>' }, cart: { body: '<path d="M2 2"/>' } },
  },
  "https://api.iconify.design/search": { icons: ["mdi:home"] },
};

async function catalog(): Promise<IconCatalog> {
  const instance = new IconCatalog({
    fetch: async (input) => {
      const url = String(input);
      const match = Object.entries(ICONIFY_ROUTES).find(([prefix]) => url.startsWith(prefix));
      return match ? Response.json(match[1]) : new Response("not found", { status: 404 });
    },
  });
  instance.useSet(materialIcons);
  await instance.loadCollections();
  await instance.loadCollection("mdi");
  await instance.ensure([{ set: "mdi", name: "home" }]);
  return instance;
}

const div = (): HTMLElement => doc.createElement("div") as unknown as HTMLElement;
const fire = (element: HTMLElement, type: string): void => {
  element.dispatchEvent(new (globalThis as unknown as { window: Window }).window.Event(type));
};

interface Setup {
  editor: Editor;
  container: HTMLElement;
  summary: HTMLElement;
  picks: IconRef[];
  catalog: IconCatalog;
  paint: () => void;
}

async function setup(): Promise<Setup> {
  const editor = new Editor(createDoc("browser"));
  const container = div();
  const summary = div();
  const picks: IconRef[] = [];
  const instance = await catalog();
  const paint = (): void => {
    renderIconBrowser(editor, container, summary, { onPick: (ref) => picks.push(ref) }, instance);
  };
  paint();
  return { editor, container, summary, picks, catalog: instance, paint };
}

const byText = (container: HTMLElement, text: string): HTMLButtonElement =>
  [...container.querySelectorAll("button")].find((button) => button.textContent === text) as HTMLButtonElement;

beforeEach(() => resetIconBrowserState());

describe("icon browser", () => {
  test("lists the MUI catalog a page at a time", async () => {
    const { container, summary, picks, paint } = await setup();
    expect(summary.textContent).toBe("2202 of 2202 MUI icons");
    expect(container.querySelectorAll(".icon-cell")).toHaveLength(120);
    expect(container.querySelector(".icons-search")).not.toBeNull();

    (container.querySelector(".icon-cell") as HTMLButtonElement).click();
    expect(picks).toEqual([{ set: "ic", name: "baseline-abc" }]);

    byText(container, "Show 120 more").click();
    paint();
    expect(container.querySelectorAll(".icon-cell")).toHaveLength(240);
  });

  test("showing more appends a chunk and keeps the cells already drawn", async () => {
    const { container, paint } = await setup();
    const first = container.querySelector(".icon-cell");
    byText(container, "Show 120 more").click();
    paint();
    expect(container.querySelectorAll(".icon-cell")).toHaveLength(240);
    expect(container.querySelector(".icon-cell")).toBe(first);
  });

  test("filters by search text", async () => {
    const { container, summary, paint } = await setup();
    const search = container.querySelector(".icons-search") as HTMLInputElement;
    search.value = "play arrow";
    fire(search, "input");
    paint();
    expect(summary.textContent).toBe("1 of 2202 MUI icons");
    expect(container.querySelector(".icon-cell")?.getAttribute("aria-label")).toBe("PlayArrow · MUI filled");

    byText(container, "Search all Iconify sets").click();
    paint();
    expect((container.querySelector(".icons-set-select") as HTMLSelectElement).value).toBe("");
  });

  test("the theme toggle changes what the cells insert", async () => {
    const { container, picks, paint } = await setup();
    byText(container, "Outlined").click();
    paint();
    (container.querySelector(".icon-cell") as HTMLButtonElement).click();
    expect(picks[0]).toEqual({ set: "ic", name: "outline-abc" });
  });

  test("all sets: collections, a set's icons and global search", async () => {
    const { container, summary, catalog: instance, paint } = await setup();
    const choose = (value: string): void => {
      const select = container.querySelector(".icons-set-select") as HTMLSelectElement;
      select.value = value;
      fire(select, "change");
      paint();
    };
    choose("");

    expect(summary.textContent).toBe("1 Iconify collections");
    expect(container.querySelector(".icons-set-select")).not.toBeNull();
    const card = container.querySelector(".icon-set-card") as HTMLButtonElement;
    expect(card.textContent).toContain("Material Design Icons");
    card.click();
    paint();
    expect(summary.textContent).toBe("2 of 2 icons in mdi");
    expect(container.querySelectorAll(".icon-cell")).toHaveLength(2);
    const homeCell = [...container.querySelectorAll(".icon-cell")].find((cell) => cell.getAttribute("aria-label") === "mdi:home");
    expect(homeCell?.querySelector("svg")?.innerHTML).toContain("<path");

    choose("");
    expect(container.querySelectorAll(".icon-set-card")).toHaveLength(1);

    const search = container.querySelector(".icons-search") as HTMLInputElement;
    search.value = "home";
    fire(search, "input");
    await instance.loadSearch("home", 120);
    paint();
    expect(summary.textContent).toBe('1 Iconify results for "home"');
    expect(container.querySelectorAll(".icon-cell")).toHaveLength(1);
  });

  test("shows a load error with a retry", async () => {
    const broken = new IconCatalog({ fetch: async () => new Response("boom", { status: 500, statusText: "Server Error" }) });
    const editor = new Editor(createDoc("broken"));
    const container = div();
    const summary = div();
    renderIconBrowser(editor, container, summary, { onPick: () => {} }, broken);
    await broken.loadCollection("ic");
    renderIconBrowser(editor, container, summary, { onPick: () => {} }, broken);
    expect(container.querySelector(".alert-error")?.textContent).toContain("500");
    expect(container.querySelector("[aria-label=Retry]")).not.toBeNull();
  });
});
