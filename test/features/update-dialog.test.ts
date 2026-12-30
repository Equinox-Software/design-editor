import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { Window } from "../window.ts";
import type { UpdateError } from "../../src/api/updates.ts";
import { downloadVersion, readNewest } from "../../src/api/updates.ts";
import { buildMark, type PublishedVersion } from "../../src/core/product/updates.ts";
import type { PageFile } from "../../src/platform/page-file.ts";
import { pathOf } from "../../src/platform/page-file.ts";

const own = { commit: "old", date: "2026-12-29T10:00:00Z" };
const PAGE = `<html>{${buildMark({ commit: "new", date: "2026-12-30T10:00:00Z" })}}</html>`;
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

test("a page knows its place on disk", () => {
  expect(pathOf("file:///C:/My%20tools/index.html#x")).toBe("C:\\My tools\\index.html");
  expect(pathOf("file:///home/ann/index.html")).toBe("/home/ann/index.html");
  expect(pathOf("file://server/share/index.html")).toBe("\\\\server\\share\\index.html");
});

interface Trial {
  log: string[];
  status(): string;
  press(): Promise<void>;
}

async function open(text: string | null, canReplace = true): Promise<Trial> {
  const { openUpdateDialog } = await import("../../src/features/updates/update-dialog.ts");
  const log: string[] = [];
  const file: PageFile = {
    name: "index.html",
    path: "C:\\slate\\index.html",
    canReplace,
    isKnown: async () => false,
    open: async () => text,
    replace: async () => void log.push("replace"),
    forget: async () => void log.push("forget"),
  };
  openUpdateDialog({
    own,
    newest,
    file,
    news: Promise.resolve(null),
    download: async () => {
      log.push("download");
      return new Blob([PAGE]);
    },
    isPageOf: (content, version) => content.includes(buildMark(version)),
    keepDesign: async () => void log.push("keep"),
    save: (name) => void log.push(`save ${name}`),
    reload: () => void log.push("reload"),
  });
  const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 5));
  await settle();
  return {
    log,
    status: () => document.querySelector(".update .connect-status")!.textContent,
    async press() {
      document.querySelector<HTMLButtonElement>(".update footer .btn-primary")!.click();
      await settle();
    },
  };
}
const OWN_PAGE = `{${buildMark(own)}}`;

test("replaces the file, keeps the design and reloads", async () => {
  const { log, press } = await open(OWN_PAGE);
  expect(document.querySelector(".update-how")!.textContent).toContain("C:\\slate\\index.html");
  await press();
  expect(log).toEqual(["download", "replace", "keep", "reload"]);
});

test("a file another window updated is only loaded", async () => {
  const { log, press } = await open(PAGE);
  await press();
  expect(log).toEqual(["keep", "reload"]);
});

test("leaves another file, and a file it may not change, alone", async () => {
  const wrong = await open("<html>Something else</html>");
  await wrong.press();
  expect(wrong.log).toEqual(["forget"]);
  expect(wrong.status()).toContain("not the file");
  document.querySelector(".update")!.remove();
  const refused = await open(null);
  await refused.press();
  expect(refused.log).toEqual([]);
  expect(refused.status()).toContain("Nothing was changed");
});

test("hands out the file where the browser cannot replace it", async () => {
  const { log, press, status } = await open(null, false);
  await press();
  expect(log).toEqual(["download", "save index.html", "keep"]);
  expect(status()).toContain("reload");
  await press();
  expect(log.at(-1)).toBe("reload");
});
