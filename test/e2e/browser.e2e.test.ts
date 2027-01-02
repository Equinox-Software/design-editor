import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import axe from "axe-core";
import { createSigningKey, publicKeyOf, signVersion, writePackage } from "../../src/core/product/update-package.ts";
import { handOver } from "../../src/core/product/hand-over.ts";
import { HELPER_FILE, type UpdateHelper } from "../../src/core/product/update-helper.ts";
import type { Version } from "../../src/core/product/updates.ts";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildStatic } from "../../scripts/build-static.ts";
import { type Browser, type BrowserPage, findBrowser, launchBrowser, type PageOptions } from "../../scripts/browser.ts";
import { type RunningServe, spawnServe } from "./e2e-utils.ts";

setDefaultTimeout(60_000);

const binary = findBrowser();
test("CI has a browser", () => {
  expect(Boolean(binary) || !process.env.CI).toBe(true);
});

/** As on a later visit, without the first greetings. */
const GREETED = { "slate.tour.v1": "1", "slate.setup": "asked", "slate.hints.v1": '{"skipped":true,"seen":[]}' };
const PHONE: PageOptions = { width: 390, height: 800, isPhone: true };
const DESIGN = `name "Shop"

frame "Home" 0 0 360 640 {
  screen "Home"
  start
  text "Welcome" 24 24 300 32 {
    size 24 600
  }
}
`;

let folder = "";
let server: RunningServe;
let browser: Browser;
const pages: BrowserPage[] = [];

async function openEditor(options: PageOptions = {}, address = server.url): Promise<BrowserPage> {
  const page = await browser.open({ storage: GREETED, isOffline: true, ...options });
  pages.push(page);
  await page.goto(address);
  await page.until("document.querySelector('#viewport .node')");
  await page.until("document.querySelector('dialog.whats-new[open]')");
  await page.press("Escape");
  await page.until("!document.querySelector('dialog[open]')");
  return page;
}

const layerNames = (page: BrowserPage): Promise<string[]> =>
  page.evaluate("[...document.querySelectorAll('#layers-list .layer-row')].map((row) => row.textContent.trim())");
const countOf = (page: BrowserPage, selector: string): Promise<number> => page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);

const VIEWS = ["canvas", "screens", "requirements", "history", "components", "tokens", "icons", "texts", "overview", "code", "live"];

/** What keeps people out, as the WCAG up to level AA define it. */
const FIND_BARRIERS = `axe
  .run({ runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] })
  .then(({ violations }) => violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => id + " " + target)))`;

async function showView(page: BrowserPage, view: string): Promise<void> {
  await page.evaluate(`document.querySelector("#tab-${view}").click()`);
  await page.until(`document.querySelector("#stage").dataset.view === "${view}"`);
  // The view that was open before fades out behind the new one.
  await page.until(
    "[...document.querySelectorAll('.view-panel')].filter((panel) => panel.checkVisibility()).length <= 1 && !document.querySelector('.skeleton')",
  );
}

describe.skipIf(!binary)("the editor in a browser", () => {
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "slate-browser-e2e-"));
    browser = await launchBrowser(binary!);
    [server] = await Promise.all([
      spawnServe(["--port", "0"], { env: { SLATE_PROJECTS: join(folder, "projects"), CLAUDE_CONFIG_DIR: join(folder, "claude") } }),
      buildStatic({ out: join(folder, "dist"), quiet: true }),
    ]);
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  test("draws a rectangle, undoes and redoes it, and keeps it after a reload", async () => {
    const page = await openEditor();
    const before = await countOf(page, "#world .node");
    await page.press("r");
    await page.drag([700, 300], [760, 340], [820, 380]);
    await page.until(`document.querySelectorAll('#world .node').length === ${before + 1}`);
    await page.press("z", { ctrl: true });
    await page.until(`document.querySelectorAll('#world .node').length === ${before}`);
    await page.press("y", { ctrl: true });
    await page.until(`document.querySelectorAll('#world .node').length === ${before + 1}`);
    const names = await layerNames(page);
    await page.until("/saved locally/i.test(document.querySelector('#save-status').textContent)");
    await page.goto(server.url);
    await page.until(`document.querySelectorAll('#world .node').length === ${before + 1}`);
    expect(await layerNames(page)).toEqual(names);
  });

  test("saves to a project file, and asks before it overwrites a newer version", async () => {
    const project = new URL("api/projects", server.url);
    const headers = { "content-type": "application/json" };
    expect((await fetch(project, { method: "POST", headers, body: JSON.stringify({ name: "shop", template: "blank" }) })).status).toBe(201);
    const file = join(folder, "projects/shop/home.slate");
    await writeFile(file, DESIGN);

    const page = await openEditor();
    await page.click("#projects-toggle");
    await page.click('#projects-body .project-file[title*="home.slate"]');
    await page.until("document.querySelector('#world').textContent.includes('Welcome')");

    const addRectangle = async (y: number): Promise<void> => {
      const before = await countOf(page, "#world .node");
      await page.press("r");
      await page.drag([900, y], [960, y + 30], [1000, y + 40]);
      await page.until(`document.querySelectorAll('#world .node').length === ${before + 1}`);
    };
    await addRectangle(200);
    await page.press("s", { ctrl: true });
    await page.until("/saved/i.test(document.querySelector('#toast').textContent)");
    expect(await readFile(file, "utf8")).toContain("rect ");

    await writeFile(file, DESIGN.replace("Welcome", "Hello"));
    await addRectangle(300);
    await page.press("s", { ctrl: true });
    await page.until("document.querySelector('dialog[open]')?.textContent.includes('home.slate')");
    await page.press("Escape");
    await page.until("!document.querySelector('dialog[open]')");
    expect(await readFile(file, "utf8")).toContain("Hello");
  });

  test("writes text where the canvas is double-clicked", async () => {
    const page = await openEditor();
    const before = await countOf(page, "#world .node");
    await page.doubleClick([1000, 820]);
    await page.until("document.activeElement?.isContentEditable || document.activeElement?.tagName === 'TEXTAREA'");
    await page.type("Typed here");
    await page.press("Enter");
    await page.until("!document.activeElement.isContentEditable");
    expect(await page.evaluate<string>("document.querySelector('#world').textContent")).toContain("Typed here");
    expect(await countOf(page, "#world .node")).toBe(before + 1);
  });

  test("closes a dialog with its X in the corner, and gives the keyboard back", async () => {
    const page = await openEditor();
    await page.press("k", { ctrl: true });
    await page.until("document.querySelector('#palette')?.open");
    await page.type("share link options");
    await page.press("Enter");
    await page.until("document.querySelector('dialog.dialog[open]')");
    const { toRight, toTop, hasFocus } = await page.evaluate<{ toRight: number; toTop: number; hasFocus: boolean }>(`(() => {
      const dialog = document.querySelector("dialog.dialog[open]");
      const [outer, close] = [dialog, dialog.querySelector(".dialog-close")].map((element) => element.getBoundingClientRect());
      return { toRight: outer.right - close.right, toTop: close.top - outer.top, hasFocus: dialog.contains(document.activeElement) };
    })()`);
    expect([toRight < 24, toTop < 24, hasFocus]).toEqual([true, true, true]);
    await page.click("dialog.dialog[open] .dialog-close");
    await page.until("!document.querySelector('dialog[open]')");
    await page.press("r");
    await page.until(
      "document.querySelector('#viewport').matches('.tool-rect, [data-tool=rect]') || document.querySelector('[data-tool=rect]')?.getAttribute('aria-pressed') === 'true'",
    );
  });

  test("shows sheets on a phone, one at a time and within the screen", async () => {
    const page = await openEditor(PHONE);
    for (const [button, panel] of [
      ["#layers-toggle", "#left-panel"],
      ["#comments-toggle", "#comments-panel"],
      ["#agent-toggle", "#agent-panel"],
    ]) {
      await page.evaluate(`document.querySelector("${button}").click()`);
      await page.until(`document.querySelector("${panel}").checkVisibility() && !document.querySelector("#sheet-bar").classList.contains("hidden")`);
      expect(
        await page.evaluate<boolean>(
          `(() => { const box = document.querySelector("${panel}").getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth; })()`,
        ),
      ).toBe(true);
    }
    await page.click("#sheet-close");
    await page.until('document.querySelector("#sheet-bar").classList.contains("hidden")');
    expect(await page.evaluate<number>("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
  });

  test("speaks the language of the browser", async () => {
    const page = await openEditor({ language: "de-DE" });
    expect(await page.evaluate<string>("document.documentElement.lang")).toBe("de");
    expect(await page.evaluate<string>("document.querySelector('#undo').getAttribute('aria-label') ?? document.querySelector('#undo').title")).toContain(
      "ckgängig",
    );
  });

  test("zooming and changing the view leave the layers of a large design alone", async () => {
    const screen = (index: number): string =>
      `frame "Screen ${index}" ${(index % 8) * 400} ${Math.floor(index / 8) * 700} 360 640 {\n${Array.from({ length: 20 }, (_, row) => `  text "Text ${row}" 24 ${row * 30} 300 24 {\n    size 16 400\n  }\n`).join("")}}\n`;
    const text = `name "Large"\n\n${Array.from({ length: 24 }, (_, index) => screen(index)).join("\n")}`;
    const page = await openEditor({ storage: { ...GREETED, "slate.doc": text }, isStill: true });
    const layers = await countOf(page, "#world .node");
    expect(layers).toBe(504);

    /** Elements whose style the browser computes again for something done in the page. */
    const restyledBy = async (action: () => Promise<unknown>): Promise<number> => {
      let restyled = 0;
      page.on("Tracing.dataCollected", ({ value }) => {
        for (const { name, args } of value as Array<{ name: string; args?: { elementCount?: number } }>)
          if (name === "UpdateLayoutTree") restyled += args?.elementCount ?? 0;
      });
      await page.send("Tracing.start", { transferMode: "ReportEvents", categories: "devtools.timeline" });
      await action();
      await page.evaluate("new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
      const isComplete = page.waitFor("Tracing.tracingComplete");
      await page.send("Tracing.end");
      await isComplete;
      return restyled;
    };
    const wheel = (deltaY: number): Promise<unknown> =>
      page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 700, y: 450, deltaX: 0, deltaY, modifiers: 2 });
    const zoom = "document.querySelector('#zoom-label').textContent";
    const before = await page.evaluate<string>(zoom);
    expect(await restyledBy(() => wheel(-60).then(() => page.until(`${zoom} !== "${before}"`)))).toBeLessThan(layers);

    const titleHeight = "document.querySelector('#world .frame-title').getBoundingClientRect().height";
    const height = await page.evaluate<number>(titleHeight);
    await wheel(-200);
    await page.until(`${zoom} !== "${before}"`);
    expect(await page.evaluate<number>(titleHeight)).toBeCloseTo(height, 0);

    for (const selector of [".node-text", ".frame-content"])
      expect(
        await page.evaluate(`["--zoom", "--ruler-x"].map((name) => getComputedStyle(document.querySelector("#world ${selector}")).getPropertyValue(name))`),
      ).toEqual(["", ""]);

    await showView(page, "components");
    await page.until("!document.querySelector('#world .frame-title').checkVisibility()");
    await showView(page, "canvas");
    await page.until("document.querySelector('#world .frame-title').checkVisibility()");
  });

  test("runs from disk without asking anybody for anything", async () => {
    const address = pathToFileURL(join(folder, "dist/index.html")).href;
    const page = await openEditor({}, address);
    for (const view of VIEWS.filter((name) => name !== "icons")) await showView(page, view);
    expect([...new Set(page.requests.filter((url) => !/^(?:data|blob):/.test(url)))]).toEqual([address]);
  });

  describe("a page from disk updates itself", () => {
    const COMMIT = "f".repeat(40);
    const DATE = "2099-01-02T10:00:00.000Z";
    const versionOf = "globalThis.__SLATE_ASSETS__?.build.commit";
    let address = "";
    let newer = "";
    let own = "";

    beforeAll(async () => {
      address = pathToFileURL(join(folder, "dist/index.html")).href;
      const [page, version] = await Promise.all(["index.html", "version.json"].map((file) => readFile(join(folder, "dist", file), "utf8")));
      const { commit, date } = JSON.parse(version) as Version;
      own = commit;
      newer = page.replaceAll(commit, COMMIT).replaceAll(date, DATE);
    });

    /** A page whose repository offers the given version. */
    async function openWithUpdate(offered: string): Promise<BrowserPage> {
      const files: Record<string, string> = {
        "index.html": offered,
        "version.json": JSON.stringify({
          commit: COMMIT,
          date: DATE,
          sha256: createHash("sha256").update(offered).digest("hex"),
          size: Buffer.byteLength(offered),
        }),
        "changelog.md": "# Changelog\n\n## 2099-01-02 · Tomorrow\n\n### New\n\n- **Flying layers** - they fly.\n",
      };
      const page = await browser.open({ storage: { ...GREETED, "slate.settings": JSON.stringify({ updateUrl: "https://github.com/acme/slate.git" }) } });
      pages.push(page);
      page.on("Fetch.requestPaused", ({ requestId, request }) => {
        const body = files[(request as { url: string }).url.split("/").at(-1)!];
        void page.send("Fetch.fulfillRequest", {
          requestId,
          responseCode: body === undefined ? 404 : 200,
          responseHeaders: [{ name: "Access-Control-Allow-Origin", value: "*" }],
          body: Buffer.from(body ?? "").toString("base64"),
        });
      });
      await page.send("Fetch.enable", { patterns: [{ urlPattern: "https://*" }] });
      await page.goto(address);
      await page.until("document.querySelector('dialog.whats-new[open]')");
      await page.press("Escape");
      return page;
    }

    test("tells in the corner, keeps the design and runs the new version, also the next time", async () => {
      const page = await openWithUpdate(newer);
      await page.until("document.querySelector('.update-notice')");
      const before = await layerNames(page);
      await page.click(".update-notice .btn-primary");
      await page.until(`${versionOf} === "${COMMIT}" && document.querySelector("#world .node")`);
      expect(await layerNames(page)).toEqual(before);
      expect(await page.evaluate<string>("location.href")).toBe(address);
      await page.goto(address);
      await page.until(`${versionOf} === "${COMMIT}" && document.querySelector("#world .node")`);
      expect(await countOf(page, ".update-notice")).toBe(0);
    });

    /** A page in a folder of its own whose repository asks for a sign-in, and what the newer version looks like there. */
    async function openSigned(name: string): Promise<{ page: BrowserPage; at: string; place(file: string): Promise<void> }> {
      const key = await createSigningKey();
      const withKey = (page: string): string =>
        page.replace(/"build":(\{.+?"source":\{[^}]*\})(?:,"key":\{[^}]*\})?/, (_, build) => `"build":${build},"key":${JSON.stringify(publicKeyOf(key))}`);
      const [home, at] = [join(folder, name), pathToFileURL(join(folder, name, "index.html")).href];
      await mkdir(join(home, "saved"), { recursive: true });
      await writeFile(join(home, "index.html"), withKey(await readFile(join(folder, "dist/index.html"), "utf8")));
      const offered = withKey(newer);
      const version = { commit: COMMIT, date: DATE, sha256: createHash("sha256").update(offered).digest("hex"), size: Buffer.byteLength(offered) };
      const content = writePackage({ version, page: offered, signature: await signVersion(version, key) });
      const settings = { updateUrl: "ssh://git@git.example.com:7999/tools/slate.git", downloadFolder: join(home, "saved") };
      const checked = { from: `${settings.updateUrl}#web`, checkedAt: 1, newest: null };
      const page = await browser.open({ storage: { ...GREETED, "slate.settings": JSON.stringify(settings), "slate.update": JSON.stringify(checked) } });
      pages.push(page);
      return { page, at, place: (file) => writeFile(join(home, file), content) };
    }
    const isUpdated = `${versionOf} === "${COMMIT}" && document.querySelector("#world .node")`;

    test("finds the download of the browser when the repository asks for a sign-in", async () => {
      const { page, at, place } = await openSigned("signed-in");
      await page.goto(at);
      await page.until("document.querySelector('dialog.whats-new[open]')");
      await page.press("Escape");
      await page.until("document.querySelector('.update-notice .btn-primary')");
      await page.click(".update-notice .btn-primary");
      await page.until("document.querySelector('.update-notice [role=progressbar]') && !document.querySelector('.update-notice .btn-primary')");
      // The tab with the download took the front, and closes by itself once the host answers.
      await page.send("Page.bringToFront");
      await place("saved/slate-update (1).html");
      await page.until("document.querySelector('.update-notice .btn-primary')");
      await page.click(".update-notice .btn-primary");
      await page.until(isUpdated);
      expect(await page.evaluate<string>("location.href")).toBe(at);
    });

    test("finds a newer version beside the page without being asked", async () => {
      const { page, at, place } = await openSigned("beside");
      await place("slate-update.html");
      await page.goto(at);
      await page.until("document.querySelector('dialog.whats-new[open]')");
      await page.press("Escape");
      await page.until("document.querySelector('.update-notice .btn-ghost.flex-1')");
      await page.click(".update-notice .btn-primary");
      await page.until(isUpdated);
      expect(await countOf(page, ".update-notice")).toBe(0);
    });

    test("lets the computer get new versions every day, as chosen in the settings", async () => {
      const { page, at } = await openSigned("daily");
      const helper = (state: Partial<UpdateHelper>): Promise<void> =>
        writeFile(
          join(folder, "daily", HELPER_FILE),
          handOver({ isDaily: true, hasLink: true, at: "2026-12-30T08:00:00Z", fetchedAt: "2026-12-30T08:00:00Z", problem: null, ...state }),
        );
      await helper({});
      await page.goto(at);
      await page.until("document.querySelector('dialog.whats-new[open]')");
      await page.press("Escape");
      // The links would start the helper of the computer that runs this test.
      await page.evaluate("globalThis.links = []; HTMLAnchorElement.prototype.click = function () { links.push(this.href); }");
      await page.evaluate("document.querySelector('#settings-open').click()");
      const toggle = "document.querySelector('[role=switch][aria-label=\"Get new versions every day\"]')";
      await page.until(`${toggle}?.checked`);
      await page.evaluate(`${toggle}.click()`);
      await page.until("links.includes('slate-update:off')");
      await helper({ isDaily: false, at: "2026-12-30T09:00:00Z" });
      await page.until(`${toggle} && !${toggle}.checked && !${toggle}.disabled`);
      expect(page.errors).toEqual([]);
    });

    test("goes back to the file when the new version does not come up", async () => {
      const page = await openWithUpdate(newer.replace("<title>", "<title>Broken ").replace('<script type="module">', '<script type="module">throw 0;'));
      await page.click(".update-notice .btn-primary");
      for (let starts = 1; starts <= 3; starts += 1) {
        await page.until("document.title.startsWith('Broken') && document.readyState === 'complete'");
        await page.goto(address);
      }
      await page.until(`${versionOf} === "${own}" && document.querySelector("#world .node")`);
      page.errors.length = 0;
      expect(await page.evaluate<string>("localStorage.getItem('slate.page.broken')")).toBe(COMMIT);
    });
  });

  describe.each([
    ["on a desktop", { isStill: true }],
    ["in the dark", { isStill: true, scheme: "dark" }],
    ["on a phone", { isStill: true, ...PHONE }],
    ["in German", { isStill: true, language: "de-DE" }],
  ] as Array<[string, PageOptions]>)("%s", (_name, options) => {
    test("no view has barriers", async () => {
      const page = await openEditor(options);
      await page.evaluate(`${axe.source}; 0`);
      const found: string[] = [];
      for (const view of VIEWS) {
        await showView(page, view);
        const barriers = await page.evaluate<string[]>(FIND_BARRIERS);
        found.push(...barriers.map((barrier) => `${view}: ${barrier}`));
      }
      expect(found).toEqual([]);
    });
  });

  test("nothing went wrong unnoticed", () => {
    expect(pages.flatMap(({ errors }) => errors)).toEqual([]);
  });
});
