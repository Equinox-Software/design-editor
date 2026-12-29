import { afterEach, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { maybeShowWhatsNew, openWhatsNew, seenRelease, WHATS_NEW_KEY, type WhatsNewHandle } from "../../src/app/whats-new.ts";

const window = new Window({ url: "http://localhost:3000/" });
const doc = window.document as unknown as Document;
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
const RELEASE_B = RELEASE_A.replace("2026-12-29 · Interface polish", "2026-12-30 · Next update");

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
    open = await maybeShowWhatsNew({ storage, loadMarkdown: async () => RELEASE_A });
    const dialog = doc.querySelector<HTMLDialogElement>("dialog.whats-new")!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelector(".whats-new-title")?.textContent).toBe("Interface polish");
    expect(dialog.querySelectorAll(".whats-new-item")).toHaveLength(3);
    expect(dialog.querySelector(".whats-new-item .whats-new-badge")?.textContent).toBe("New");
    expect(seenRelease(storage)).toBe("2026-12-29 · Interface polish");
    expect(storage.getItem(WHATS_NEW_KEY)).toBe("2026-12-29 · Interface polish");
    dialog.querySelector<HTMLButtonElement>(".whats-new-actions .primary-btn")!.click();
    expect(doc.querySelector("dialog.whats-new")).toBeNull();

    expect(await maybeShowWhatsNew({ storage, loadMarkdown: async () => RELEASE_A })).toBeNull();
    open = await maybeShowWhatsNew({ storage, loadMarkdown: async () => RELEASE_B });
    expect(doc.querySelector(".whats-new-title")?.textContent).toBe("Next update");
  });

  test("first run lets the tour lead and marks the release seen; openWhatsNew forces it", async () => {
    const storage = memory();
    expect(await maybeShowWhatsNew({ storage, loadMarkdown: async () => RELEASE_A, firstRun: true })).toBeNull();
    expect(seenRelease(storage)).toBe("2026-12-29 · Interface polish");
    expect(doc.querySelector("dialog.whats-new")).toBeNull();
    open = await openWhatsNew({ storage, loadMarkdown: async () => RELEASE_A });
    expect(doc.querySelector("dialog.whats-new")).not.toBeNull();
  });

  test("Escape cancels the card and remembers the release", async () => {
    const storage = memory();
    open = await maybeShowWhatsNew({ storage, loadMarkdown: async () => RELEASE_A });
    const dialog = doc.querySelector<HTMLDialogElement>("dialog.whats-new")!;
    const event = new window.Event("cancel", { cancelable: true });
    dialog.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(doc.querySelector("dialog.whats-new")).toBeNull();
    expect(seenRelease(storage)).toBe("2026-12-29 · Interface polish");
  });

  test("opens the full changelog from the card", async () => {
    const storage = memory();
    let opened = 0;
    open = await maybeShowWhatsNew({
      storage,
      loadMarkdown: async () => RELEASE_A,
      openChangelog: () => void (opened += 1),
    });
    const button = [...doc.querySelectorAll<HTMLButtonElement>(".whats-new-actions button")].find((entry) => entry.textContent === "Open changelog")!;
    button.click();
    expect(opened).toBe(1);
    expect(doc.querySelector("dialog.whats-new")).toBeNull();
  });
});
