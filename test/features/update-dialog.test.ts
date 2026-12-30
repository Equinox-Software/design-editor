import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { Window } from "../window.ts";
import type { UpdateError } from "../../src/api/updates.ts";
import { downloadVersion, readNewest } from "../../src/api/updates.ts";
import type { PublishedVersion } from "../../src/core/product/updates.ts";

const own = { commit: "old", date: "2026-12-29T10:00:00Z" };
const PAGE = "<html>new</html>";
const newest: PublishedVersion = { commit: "new", date: "2026-12-30T10:00:00Z", sha256: createHash("sha256").update(PAGE).digest("hex"), size: PAGE.length };
const source = { url: "https://github.com/acme/slate.git", branch: "web" };

let window: Window;
const realFetch = globalThis.fetch;
beforeEach(() => {
  window = new Window({ url: "http://localhost/" });
  Object.assign(globalThis, { window, document: window.document, HTMLElement: window.HTMLElement });
});
afterEach(() => {
  globalThis.fetch = realFetch;
  window.close();
});

const answer = (make: () => Response | Promise<Response>): RequestInit[] => {
  const sent: RequestInit[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(init);
    return make();
  }) as unknown as typeof fetch;
  return sent;
};
const troubleOf = async (run: Promise<unknown>): Promise<string> =>
  run.then(
    () => "none",
    (cause: UpdateError) => cause.trouble,
  );

test("reads the newest version without telling who asks, and names what is wrong", async () => {
  const [sent] = [answer(() => Response.json(newest))];
  expect(await readNewest(source)).toEqual(newest);
  expect(sent[0]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
  expect(await troubleOf(readNewest({ ...source, url: "ssh://git@git.example.com:7999/a/b.git" }))).toBe("host");
  answer(() => new Response("", { status: 404 }));
  expect(await troubleOf(readNewest(source))).toBe("missing");
  answer(() => new Response("<html>"));
  expect(await troubleOf(readNewest(source))).toBe("missing");
  answer(() => Promise.reject(new TypeError("fetch failed")));
  expect(await troubleOf(readNewest(source))).toBe("offline");
});

test("takes a page only when it is the announced one", async () => {
  answer(() => new Response(PAGE));
  const shares: number[] = [];
  expect(await (await downloadVersion(source, newest, (share) => shares.push(share))).text()).toBe(PAGE);
  expect(shares.at(-1)).toBe(1);
  answer(() => new Response(PAGE.replace("new", "bad")));
  expect(await troubleOf(downloadVersion(source, newest, () => {}))).toBe("mismatch");
});

const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 5));
const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

test("the dialog shows what is new, makes way and starts the update", async () => {
  const { openUpdateDialog } = await import("../../src/features/updates/update-dialog.ts");
  let updates = 0;
  const item = { section: "New", title: "Snappy canvas", detail: "Zooming is faster." };
  const news = { id: "2026-12-30", date: "2026-12-30", title: "Speed", sections: [{ heading: "New", items: [item] }], items: [item] };
  openUpdateDialog({ own, newest, news: Promise.resolve(news), update: () => (updates += 1) });
  await settle();
  expect(find(".update .dialog-head").textContent).toContain("December 29, 2026 → December 30, 2026");
  expect(find(".update .whats-new-item").textContent).toContain("Snappy canvas");
  find(".update footer .btn-primary").click();
  expect([updates, document.querySelector(".update")]).toEqual([1, null]);
});

test("the notice shows every step, and lets the person try again", async () => {
  const { showUpdateNotice } = await import("../../src/features/updates/update-notice.ts");
  const seen: string[] = [];
  const read = (): string => `${find(".update-notice strong").textContent} ${find(".update-notice [role=progressbar]").getAttribute("aria-valuenow")}`;
  let isOffline = true;
  const log: string[] = [];
  showUpdateNotice({
    date: "December 30, 2026",
    showNews: () => log.push("news"),
    problem: () => "No connection.",
    dismissed: () => log.push("dismissed"),
    async update(progress) {
      progress("download", 0.5);
      seen.push(read());
      if (isOffline) throw new Error("offline");
      progress("keep", 0);
      seen.push(read());
      progress("start", 1);
      seen.push(read());
    },
  });
  const [news, start] = document.querySelectorAll<HTMLButtonElement>(".update-notice .btn-ghost.flex-1, .update-notice .btn-primary");
  news.click();
  start.click();
  await settle();
  expect(find(".update-notice .alert-text").textContent).toBe("No connection.");
  expect([start.textContent, find(".update-notice [role=progressbar]").classList.contains("hidden")]).toEqual(["Try again", true]);
  isOffline = false;
  start.click();
  await settle();
  expect(seen).toEqual(["Downloading the new version… 43", "Downloading the new version… 43", "Saving your design… 86", "Starting the new version… 100"]);
  expect(start.parentElement!.classList.contains("hidden")).toBe(true);
  find(".update-notice [aria-label=Later]").click();
  expect([log, document.querySelector(".update-notice")]).toEqual([["news", "dismissed"], null]);
});
