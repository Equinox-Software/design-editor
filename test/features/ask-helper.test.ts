import { describe, expect, test } from "bun:test";
import type { UpdateHelper } from "../../src/core/product/update-helper.ts";
import { askHelper } from "../../src/features/updates/ask-helper.ts";

const FOLDER = "file:///C:/slate/dist/";
const timing = { every: 1, atMost: 40 };
const stateAt = (at: string, more: Partial<UpdateHelper> = {}): UpdateHelper => ({
  isDaily: false,
  hasLink: true,
  at,
  fetchedAt: null,
  problem: null,
  ...more,
});

/** A computer whose helper answers a few looks after the link was opened. */
function computer(
  answer: UpdateHelper | null,
  looks = 3,
): { read(files: string[]): Promise<unknown[]>; open(link: string): void; opened: string[]; files: Set<string> } {
  const opened: string[] = [];
  const files = new Set<string>();
  let left = looks;
  return {
    opened,
    files,
    open: (link) => void opened.push(link),
    read: async (asked) => {
      for (const file of asked) files.add(file);
      return [opened.length && answer && (left -= 1) < 0 ? answer : stateAt("before")];
    },
  };
}

describe("asking the helper on this computer", () => {
  test("opens its link and waits for the answer beside the page", async () => {
    const answer = stateAt("after", { isDaily: true });
    const { read, open, opened, files } = computer(answer);
    expect(await askHelper({ task: "on", folder: FOLDER, read, open, timing: { every: 1, atMost: 5000 } })).toEqual(answer);
    expect(opened).toEqual(["slate-update:on"]);
    expect([...files]).toEqual([`${FOLDER}slate-helper.html`]);
  });

  test("gives up when nobody answers", async () => {
    const { read, open } = computer(null);
    expect(await askHelper({ task: "fetch", folder: FOLDER, read, open, timing })).toBeNull();
  });

  test("stops when the person stops it", async () => {
    const stop = new AbortController();
    const { read, open, opened } = computer(stateAt("after"));
    stop.abort();
    expect(await askHelper({ task: "fetch", folder: FOLDER, read, open, signal: stop.signal, timing })).toBeNull();
    expect(opened).toHaveLength(1);
  });
});
