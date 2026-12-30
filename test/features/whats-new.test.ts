import { afterEach, describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { greetWithNews, readNews, showWhatsNew, WHATS_NEW_KEY, type WhatsNewHandle } from "../../src/app/greetings/whats-new.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document;
(globalThis as unknown as { window: unknown }).window = window;
(globalThis as unknown as { document: Document }).document = doc;
(globalThis as unknown as { Event: unknown }).Event = window.Event;

const RELEASE_A = `# Changelog

## 2026-12-29 · Interface polish

### New

- **Feature hints** - short tips point at a feature the first time it opens.
- **What changed** - after an update a compact card lists new features.

### Changed

- **Cleaner layers** - rows show locks.
`;
const RELEASE_B = RELEASE_A.replace(
  "## 2026-12-29",
  "## 2026-12-30 · Next update\n\n### Fixed\n\n- Pasting `code` keeps its place. See [Projects](projects.md).\n\n## 2026-12-29",
);

const newsOf = async (markdown: string) => (await readNews(async () => markdown))!;

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

let open: WhatsNewHandle | null = null;
afterEach(() => {
  open?.close();
  open = null;
  for (const dialog of [...doc.querySelectorAll("dialog.whats-new")]) dialog.remove();
});

describe("what changed card", () => {
  test("opens for a new release, remembers it and opens again for the next one", async () => {
    const storage = memory();
    open = greetWithNews(await newsOf(RELEASE_A), { storage });
    const dialog = doc.querySelector<HTMLDialogElement>("dialog.whats-new")!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelector(".dialog-title")?.textContent).toBe("Interface polish");
    expect(dialog.querySelectorAll(".whats-new-item")).toHaveLength(3);
    expect([...dialog.querySelectorAll(".whats-new-badge")].map((badge) => badge.textContent)).toEqual(["New", "Changed"]);
    expect(storage.getItem(WHATS_NEW_KEY)?.split(" ")).toHaveLength(3);
    dialog.querySelector<HTMLButtonElement>(".dialog-close")!.click();
    expect(doc.querySelector("dialog.whats-new")).toBeNull();

    expect(greetWithNews(await newsOf(RELEASE_A), { storage })).toBeNull();
    open = greetWithNews(await newsOf(RELEASE_B), { storage });
    expect(doc.querySelector(".dialog-title")?.textContent).toBe("Next update");
    expect([...doc.querySelectorAll(".whats-new-item")].map((item) => item.innerHTML.replace(/(whats-new-item-title)[^"]*/, "$1"))).toEqual([
      '<strong class="whats-new-item-title">Pasting <code>code</code> keeps its place.</strong>',
    ]);
  });

  test("first run lets the tour lead and marks the release seen; it can still be opened", async () => {
    const storage = memory();
    expect(greetWithNews(await newsOf(RELEASE_A), { storage, firstRun: true })).toBeNull();
    expect(storage.getItem(WHATS_NEW_KEY)).not.toBeNull();
    expect(doc.querySelector("dialog.whats-new")).toBeNull();
    open = showWhatsNew((await newsOf(RELEASE_A)).latest);
    expect(doc.querySelector("dialog.whats-new")).not.toBeNull();
  });

  test("Escape cancels the card and remembers the release", async () => {
    const storage = memory();
    open = greetWithNews(await newsOf(RELEASE_A), { storage });
    const dialog = doc.querySelector<HTMLDialogElement>("dialog.whats-new")!;
    const event = new window.Event("cancel", { cancelable: true });
    dialog.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(doc.querySelector("dialog.whats-new")).toBeNull();
    expect(storage.getItem(WHATS_NEW_KEY)).not.toBeNull();
  });

  test("opens the full changelog from the card", async () => {
    const storage = memory();
    let opened = 0;
    open = greetWithNews(await newsOf(RELEASE_A), {
      storage,
      openChangelog: () => void (opened += 1),
    });
    const button = [...doc.querySelectorAll<HTMLButtonElement>(".dialog-foot button")].find((entry) => entry.textContent === "Open changelog")!;
    button.click();
    expect(opened).toBe(1);
    expect(doc.querySelector("dialog.whats-new")).toBeNull();
  });

  test("without anything to tell there are no news", async () => {
    expect(await readNews(async () => null)).toBeNull();
    expect(await readNews(async () => "# Changelog\n")).toBeNull();
    expect(await readNews(async () => "# Changelog\n\n## 2026-12-30 · Quiet day\n\nNothing visible.\n")).toBeNull();
  });
});
