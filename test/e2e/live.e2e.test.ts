import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, type BrowserPage, findBrowser, launchBrowser } from "../../scripts/browser.ts";
import type { CapturedLayer, PageCapture } from "../../src/shared/live-protocol.ts";
import { type RunningServe, spawnServe } from "./e2e-utils.ts";

setDefaultTimeout(60_000);

const binary = findBrowser();
const GREETED = { "slate.tour.v1": "1", "slate.setup": "asked", "slate.hints.v1": '{"skipped":true,"seen":[]}' };
const APP = "document.querySelector('#live-frame').contentWindow";

/** Calls the server of the app in the ways apps do, and leaves the answers in `window.answers`. */
const REQUESTS = `
  const ask = (work) => Promise.race([Promise.resolve().then(work), new Promise((_, no) => setTimeout(no, 5000, "no answer"))]).catch((error) => "failed: " + error);
  const text = async (...request) => (await fetch(...request)).text();
  const first = (source) => new Promise((ok, no) => { source.onmessage = (event) => ok(event.data); source.onerror = () => no("error"); });
  Promise.all([
    ask(() => text("/api/me")),
    ask(() => text(location.origin + "/api/me", { credentials: "include", headers: { "x-shop": "7" } })),
    ask(() => text(new Request("/api/me"))),
    ask(() => new Promise((ok, no) => {
      const request = new XMLHttpRequest();
      request.open("GET", location.origin + "/api/me");
      request.onload = () => ok(request.responseText);
      request.onerror = () => no("error");
      request.send();
    })),
    ask(() => first(new WebSocket("ws://" + location.host + "/ws"))),
    ask(() => first(new Worker("/worker.js"))),
    ask(() => text(URL.createObjectURL(new Blob(["blob"])))),
  ]).then((answers) => { window.answers = answers; });`;

const PAGES: Record<string, string> = {
  "/shop/requests": `<body><script>${REQUESTS}</script></body>`,
  "/shop/first": "<body><h1>First</h1></body>",
  "/shop/based": `<head><base href="/"></head><body><script src="chunk.js"></script></body>`,
};

let folder = "";
let server: RunningServe;
let browser: Browser;
let page: BrowserPage;
let app: ReturnType<typeof Bun.serve>;
let appUrl = "";

function answer(request: Request): Response {
  const { pathname } = new URL(request.url);
  const isKnown = /session=1/.test(request.headers.get("cookie") ?? "");
  if (pathname === "/api/me") return new Response(isKnown ? `known${request.headers.get("x-shop") ?? ""}` : "stranger");
  if (pathname === "/worker.js") return new Response("postMessage('worked')", { headers: { "content-type": "text/javascript" } });
  if (pathname === "/chunk.js") return new Response("window.chunk = 'loaded'", { headers: { "content-type": "text/javascript" } });
  if (pathname === "/enter")
    return new Response(null, { status: 302, headers: { location: isKnown ? "/shop/first" : "/enter", "set-cookie": "session=1; Path=/; HttpOnly" } });
  if (pathname === "/leave")
    return new Response(`<body><script>location.href = "http://127.0.0.1:${app.port}/shop/first"</script></body>`, {
      headers: { "content-type": "text/html" },
    });
  return new Response(PAGES[pathname] ?? "", { headers: { "content-type": "text/html", "set-cookie": "session=1; Path=/" } });
}

async function openLive(path: string): Promise<void> {
  await page.evaluate(`(() => {
    document.querySelector("#tab-live").click();
    document.querySelector("#live-url").value = ${JSON.stringify(appUrl + path)};
    document.querySelector("#live-form").requestSubmit();
  })()`);
  await page.until("document.querySelector('#live-loading').classList.contains('hidden')");
}

/** Opens a page of the app with this body and measures it. */
async function capture(body: string): Promise<PageCapture> {
  PAGES["/shop/capture"] = `<!doctype html><style>body { margin: 0; font: 16px Arial }</style><body>${body}</body>`;
  await openLive("/shop/capture");
  return page.evaluate<PageCapture>(`${APP}.__slateLiveBridge.capture()`);
}

const allLayers = (layers: CapturedLayer[]): CapturedLayer[] => layers.flatMap((layer) => [layer, ...allLayers(layer.children ?? [])]);
const textsOf = ({ layers }: PageCapture): CapturedLayer[] => allLayers(layers).filter(({ kind }) => kind === "text");

describe.skipIf(!binary)("the live view in a browser", () => {
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "slate-live-e2e-"));
    app = Bun.serve({
      port: 0,
      fetch: (request, self) => (new URL(request.url).pathname === "/ws" && self.upgrade(request, { data: undefined }) ? undefined : answer(request)),
      websocket: { open: (socket) => void socket.send("hot"), message: () => {} },
    });
    appUrl = `http://localhost:${app.port}`;
    [browser, server] = await Promise.all([
      launchBrowser(binary!),
      spawnServe(["--port", "0"], { env: { SLATE_PROJECTS: join(folder, "projects"), CLAUDE_CONFIG_DIR: join(folder, "claude") } }),
    ]);
    page = await browser.open({ storage: GREETED, isOffline: true });
    await page.goto(server.url);
    await page.until("document.querySelector('dialog.whats-new[open]')");
    await page.press("Escape");
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
    await app?.stop(true);
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  test("says that a page left for another site, and can open the next one", async () => {
    await openLive("/leave");
    await page.until("/another site/.test(document.querySelector('#live-status').textContent)", 5000);
    expect(await page.evaluate("document.querySelector('#live-capture').disabled")).toBe(true);
    expect(page.errors).toEqual([]);
    await openLive("/shop/first");
    expect(await page.evaluate("document.querySelector('#live-status').textContent")).toBe("connected");
  });

  test("reloads the page the app is on, and a capture remembers its real address", async () => {
    await openLive("/shop/first");
    await page.evaluate(`${APP}.history.pushState({}, "", "/shop/second?tab=2#end")`);
    await page.evaluate("document.querySelector('#live-reload').click()");
    await page.until(`${APP}?.location.pathname === "/shop/second" && document.querySelector('#live-status').textContent === "connected"`, 5000);
    expect(await page.evaluate("document.querySelector('#live-url').value")).toBe(`${appUrl}/shop/second?tab=2#end`);
    expect(await page.evaluate(`${APP}.location.hash`)).toBe("#end");
    await page.evaluate(`${APP}.document.body.innerHTML = "<h1>Second</h1>"`);
    await page.evaluate("document.querySelector('#live-capture').click()");
    await page.until("document.querySelector('#stage').dataset.view === 'canvas'", 5000);
    await page.evaluate("document.querySelector('#tab-code').click()");
    await page.until(`document.querySelector("#code-input").value.includes('live-url "${appUrl}/shop/second?tab=2#end"')`, 5000);
  });

  test("answers the requests of the app as its own server does", async () => {
    await openLive("/shop/requests");
    await page.until(`${APP}.answers`, 8000);
    expect(await page.evaluate<string[]>(`${APP}.answers`)).toEqual(["known", "known7", "known", "known", "hot", "worked", "blob"]);
  });

  test("keeps the cookies of a redirect, and the base address a page has", async () => {
    await page.send("Network.clearBrowserCookies");
    await openLive("/enter");
    expect(await page.evaluate(`${APP}.location.pathname`)).toBe("/shop/first");
    await openLive("/shop/based");
    expect(await page.evaluate(`${APP}.chunk`)).toBe("loaded");
  });

  test("the frame of the picked element follows it", async () => {
    PAGES["/shop/pick"] =
      `<body style="margin:0"><div id="list" style="height:200px;overflow:auto"><p id="row" style="margin:100px 0 900px;width:80px;height:20px">Row</p></div></body>`;
    await openLive("/shop/pick");
    await page.evaluate(`${APP}.document.querySelector("#row").click()`);
    const isFramed = `(() => {
      const frame = [...${APP}.document.documentElement.children].find((element) => element.style.border.includes("rgb(232, 89, 12)")).getBoundingClientRect();
      const row = ${APP}.document.querySelector("#row").getBoundingClientRect();
      return frame.y === row.y && frame.width === row.width;
    })()`;
    expect(await page.evaluate(isFramed)).toBe(true);
    await page.evaluate(`${APP}.document.querySelector("#list").scrollTop = 40`);
    await page.until(isFramed, 2000);
    await page.evaluate(`(() => {
      const width = document.querySelector('[data-prop="width"] input');
      width.value = "140px";
      width.dispatchEvent(new Event("input"));
    })()`);
    await page.until(isFramed, 2000);
  });

  test("captures what an app scrolls inside its window", async () => {
    const captured = await capture(
      `<style>html, body { height: 100% }</style><header style="height:50px">Shop</header><main style="height:calc(100% - 50px);overflow:auto"><div style="height:3000px">Top</div><p>Last line</p></main>`,
    );
    expect(textsOf(captured).map(({ text }) => text)).toContain("Last line");
    expect(captured.height).toBeGreaterThan(3050);
    expect(await page.evaluate(`document.querySelector("#live-frame").style.height`)).toBe("");
    expect((await page.evaluate<PageCapture>(`${APP}.__slateLiveBridge.capture(false)`)).height).toBeLessThan(1000);
  });

  test("captures text as large and as long as the page shows it", async () => {
    const captured = await capture(
      `<label style="display:inline-block;transform:scale(.75)">Name</label>
       <div style="width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">A name that is too long for its column</div>
       <span style="color:oklch(0.628 0.258 29.23)">Overdue</span>
       <b class="must">City</b><style>.must::after { content: " *" }</style>`,
    );
    const texts = textsOf(captured);
    // The page only tells whole pixels, so the scale is as exact as the width of the text allows.
    expect(texts.find(({ text }) => text === "Name")!.fontSize!).toBeCloseTo(12, 0);
    expect(texts.find(({ text }) => text?.startsWith("A name"))).toMatchObject({ text: expect.stringMatching(/^A name.*…$/), w: 90 });
    expect(texts.find(({ text }) => text === "Overdue")?.color).toBe("#FF0000");
    const [city, star] = [texts.find(({ text }) => text === "City")!, texts.find(({ text }) => text === "*")!];
    expect(star.x).toBeGreaterThanOrEqual(city.x + city.w - 1);
  });

  test("captures the lines of a paragraph that is partly bold one by one", async () => {
    const texts = textsOf(await capture(`<p style="width:200px">Some words before <b>bold ones</b> and enough words after them to fill two more lines</p>`));
    const boxes = texts.map(({ x, y, w, h }) => ({ x, y, right: x + w, bottom: y + h }));
    for (const [index, one] of boxes.entries())
      for (const other of boxes.slice(index + 1))
        expect(one.x < other.right - 1 && other.x < one.right - 1 && one.y < other.bottom - 1 && other.y < one.bottom - 1).toBe(false);
    expect(texts.map(({ text }) => text).join(" ")).toBe("Some words before bold ones and enough words after them to fill two more lines");
  });

  test("captures gradients, background pictures and icons from a sprite", async () => {
    const PICTURE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E";
    const captured = await capture(
      `<svg width="0" height="0"><symbol id="home" viewBox="0 0 9 9"><path d="M1 2h3"/></symbol></svg>
       <header style="background:linear-gradient(90deg, #400000, #800000);height:40px"><svg width="20" height="20"><use href="#home"></use></svg></header>
       <div style="width:30px;height:30px;background:url(&quot;${PICTURE}&quot;) center/contain no-repeat"></div>`,
    );
    const layers = allLayers(captured.layers);
    expect(layers.find(({ name }) => name === "header")?.fill).toBe("#600000");
    expect(atob(layers.find(({ name }) => name === "Icon")!.url!.split(",")[1])).toContain("M1 2h3");
    expect(atob(layers.find(({ kind, w }) => kind === "image" && w === 30)!.url!.split(",")[1])).toBe("<svg xmlns='http://www.w3.org/2000/svg'/>");
  });
});
