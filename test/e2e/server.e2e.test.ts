import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDoc, createNode } from "../../src/core/design/model.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { smokeServer } from "../../scripts/smoke.ts";
import { spawnServe, type RunningServe } from "./e2e-utils.ts";

setDefaultTimeout(45_000);
/** Every version starts several git processes, which a virus scanner can slow down a lot. */
const GIT_TIMEOUT = 180_000;

let workspace = "";
let codebase = "";
let server: RunningServe;

beforeAll(async () => {
  workspace = await mkdtemp(join(tmpdir(), "slate-e2e-projects-"));
  codebase = await mkdtemp(join(tmpdir(), "slate-e2e-codebase-"));
  await mkdir(join(codebase, "ui"), { recursive: true });
  await writeFile(join(codebase, "ui", "page.json"), JSON.stringify({ uiSchema: { type: "VerticalLayout", elements: [] } }));
  server = await spawnServe(["--host", "0.0.0.0", "--port", "0"], {
    env: { SLATE_PROJECTS: workspace },
  });
});

afterAll(async () => {
  await server?.stop();
  await rm(workspace, { recursive: true, force: true });
  await rm(codebase, { recursive: true, force: true });
});

const api = (path: string, init?: RequestInit): Promise<Response> => fetch(new URL(path, server.url), init);

describe("dev server startup and static serving", () => {
  test("advertises the favicon, client script, styles and brand shell", async () => {
    const index = await fetch(server.url);
    expect(index.status).toBe(200);
    expect(index.headers.get("content-type")).toContain("text/html");
    const html = await index.text();
    expect(html).toContain("<title>Slate — design lives next to code</title>");
    expect(html).toContain('rel="icon"');
    expect(html).toContain("favicon.svg");
    expect(html).toMatch(/class="brand-lockup\b/);
    expect(html).toContain(">Slate</span>");
    expect(html).toContain("app.js");
  });

  test("serves the bundled client, styles and assets with the right content types", async () => {
    const css = await fetch(new URL("styles.css", server.url));
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toContain("text/css");
    expect(await css.text()).toContain("--brand-cobalt");

    const js = await fetch(new URL("app.js", server.url));
    expect(js.status).toBe(200);
    expect(js.headers.get("content-type")).toContain("javascript");
    const bundle = await js.text();
    expect(bundle.length).toBeGreaterThan(20_000);
    expect(bundle).not.toStartWith("console.error(");

    const favicon = await fetch(new URL("favicon.svg", server.url));
    expect(favicon.headers.get("content-type")).toContain("image/svg+xml");
    expect(await favicon.text()).toContain("Slate");

    const samples = await fetch(new URL("samples/moonbox.slate", server.url));
    expect(samples.status).toBe(200);
    expect(await samples.text()).toContain("name ");
  });

  test("only exposes the public page files", async () => {
    for (const path of ["package.json", "serve.ts", "src/main.ts", ".git/config", ".env", "bun.lock", "test/format.test.ts"]) {
      const response = await fetch(new URL(path, server.url));
      expect(response.status).toBe(404);
    }
    expect((await fetch(new URL("..%2Fpackage.json", server.url))).status).toBe(404);
    expect((await fetch(new URL("docs/../package.json", server.url))).status).toBe(404);
  });

  test("serves documentation and the icon catalog", async () => {
    const index = (await (await fetch(new URL("api/docs", server.url))).json()) as Array<{ slug: string }>;
    expect(index.map((entry) => entry.slug)).toContain("README");
    const page = await fetch(new URL("api/docs/design-editor", server.url));
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/markdown");
    expect(await page.text()).toContain("Visual identity");
    expect((await fetch(new URL("api/docs/not-a-page", server.url))).status).toBe(404);
    const icons = await fetch(new URL("data/icons-ic.json.gz", server.url));
    expect(icons.status).toBe(200);
    expect((await icons.arrayBuffer()).byteLength).toBeGreaterThan(10_000);
  });

  test("reports local and network addresses over /api/network", async () => {
    const response = await api("api/network");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const info = (await response.json()) as { localUrl: string; networkUrls: string[]; shared: boolean };
    expect(info.localUrl).toBe(server.url);
    expect(Array.isArray(info.networkUrls)).toBe(true);
    expect(info.shared).toBe(info.networkUrls.length > 0);
    expect(server.output()).toContain(`Local:   ${server.url}`);
    if (info.networkUrls.length > 0) expect(server.output()).toContain("Network: http://");
    else expect(server.output()).toContain("Network: no local network address found");
  });

  test("passes the shared smoke contract", async () => {
    const result = await smokeServer(server.url, { requireNetwork: false });
    expect(result.checks.length).toBeGreaterThanOrEqual(15);
  });
});

describe("project API over HTTP", () => {
  let project = "";

  test("creates a project from a template and reads its design", async () => {
    project = `e2e-${Date.now().toString(36)}`;
    const created = await api("api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: project, template: "shop-flow" }),
    });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { name: string; files: Array<{ path: string }> };
    expect(body.name).toBe(project);
    expect(body.files.map((file) => file.path)).toContain("shop-flow.slate");

    const file = await api(`api/projects/${project}/file?path=shop-flow.slate`);
    expect(file.status).toBe(200);
    expect(file.headers.get("x-slate-version")).toBeTruthy();
    expect(await file.text()).toContain('name "');
  });

  test(
    "saves edits, detects conflicts, keeps history and restores versions",
    async () => {
      const path = "shop-flow.slate";
      const first = await api(`api/projects/${project}/file?path=${path}`);
      const original = await first.text();
      const base = first.headers.get("x-slate-version")!;

      const saved = await api(`api/projects/${project}/file?path=${path}`, {
        method: "PUT",
        headers: { "content-type": "text/plain", "x-slate-base": base },
        body: `${original}\n# e2e edit\n`,
      });
      expect(saved.status).toBe(200);
      const savedBody = (await saved.json()) as { version: { short: string }; content: string };
      expect(savedBody.version.short.length).toBeGreaterThanOrEqual(7);

      const conflict = await api(`api/projects/${project}/file?path=${path}`, {
        method: "PUT",
        headers: { "content-type": "text/plain", "x-slate-base": base },
        body: 'name "stale"',
      });
      expect(conflict.status).toBe(409);
      expect(((await conflict.json()) as { version?: string }).version).toBeString();

      const history = (await (await api(`api/projects/${project}/history`)).json()) as { entries: Array<{ hash: string; subject: string }> };
      expect(history.entries.length).toBeGreaterThanOrEqual(2);
      expect(history.entries[0].subject).toContain("shop-flow.slate");
      const older = history.entries[1];
      const detail = await api(`api/projects/${project}/history/${older.hash}`);
      expect(((await detail.json()) as { patch: string }).patch).toContain("shop-flow.slate");
      const restored = await api(`api/projects/${project}/history/${older.hash}/restore`, { method: "POST" });
      expect(restored.status).toBe(200);
      expect(await (await api(`api/projects/${project}/file?path=${path}`)).text()).toBe(original);
    },
    GIT_TIMEOUT,
  );

  test("stores framework, live URL and codebase links", async () => {
    const framework = await api(`api/projects/${project}/framework`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ framework: "daisyui" }),
    });
    expect(framework.status).toBe(200);
    expect(((await framework.json()) as { framework: string }).framework).toBe("daisyui");

    const live = await api(`api/projects/${project}/live`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "http://localhost:5173/" }),
    });
    expect(live.status).toBe(200);

    const connected = await api(`api/projects/${project}/codebase`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: codebase }),
    });
    expect(connected.status).toBe(200);
    const screens = (await (await api(`api/projects/${project}/screens?lang=en`)).json()) as { screens?: unknown[] };
    expect(Array.isArray(screens.screens ?? [])).toBe(true);
    const disconnected = await api(`api/projects/${project}/codebase`, { method: "DELETE" });
    expect(((await disconnected.json()) as { codebase: null }).codebase).toBeNull();

    const listed = (await (await api("api/projects")).json()) as { projects: Array<{ name: string; framework?: string; liveUrl?: string }> };
    expect(listed.projects.find((entry) => entry.name === project)).toMatchObject({ framework: "daisyui", liveUrl: "http://localhost:5173/" });
  });

  test("imports a local folder and refuses path escapes and cross-origin writes", async () => {
    const source = await mkdtemp(join(tmpdir(), "slate-e2e-import-"));
    try {
      await writeFile(join(source, "imported.slate"), 'name "Imported"\n');
      const imported = await api("api/projects/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "folder", path: source, name: `imported-${Date.now().toString(36)}` }),
      });
      expect(imported.status).toBe(201);
    } finally {
      await rm(source, { recursive: true, force: true });
    }

    const escaped = await api(`api/projects/${project}/file?path=${encodeURIComponent("../outside.slate")}`, {
      method: "PUT",
      headers: { "content-type": "text/plain", "x-slate-base": "none" },
      body: 'name "escape"',
    });
    expect(escaped.status).toBe(400);

    const crossOrigin = await api("api/projects", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ name: "evil" }),
    });
    expect(crossOrigin.status).toBe(403);
  });

  test("browses folders for the picker", async () => {
    const browsed = await api(`api/fs/browse?path=${encodeURIComponent(codebase)}`);
    expect(browsed.status).toBe(200);
    const body = (await browsed.json()) as { path: string; dirs: Array<{ name: string }> };
    expect(body.path).toBe(codebase);
    expect(body.dirs.map((entry) => entry.name)).toContain("ui");
  });
});

describe("live preview proxy over HTTP", () => {
  test("proxies a local page, drops its CSP and passes assets through", async () => {
    const original = createDoc("live");
    const frame = createNode("frame", { name: "Home", w: 100, h: 100 });
    original.root.push(frame);
    expect(serializeDesign(original)).toContain("Home");

    const upstream = Bun.serve({
      port: 0,
      fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === "/app.js") return new Response("window.live = true;", { headers: { "content-type": "application/javascript" } });
        return new Response(
          '<html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"></head><body><h1>Live &amp; OK</h1><script src="/app.js"></script></body></html>',
          { headers: { "content-type": "text/html" } },
        );
      },
    });
    try {
      const target = `http://127.0.0.1:${upstream.port}/`;
      const proxied = await fetch(new URL(`api/live/proxy?url=${encodeURIComponent(target)}`, server.url));
      expect(proxied.status).toBe(200);
      expect(proxied.headers.get("content-type")).toContain("text/html");
      const html = await proxied.text();
      expect(html).toContain(`<base href="${target}">`);
      expect(html).not.toContain("Content-Security-Policy");
      expect(html).toContain("Live &amp; OK");

      const asset = await fetch(new URL(`api/live/proxy?url=${encodeURIComponent(`${target}app.js`)}`, server.url));
      expect(asset.status).toBe(200);
      expect(asset.headers.get("content-type")).toContain("javascript");
      expect(await asset.text()).toContain("window.live");

      const refused = await fetch(new URL(`api/live/proxy?url=${encodeURIComponent("http://example.com/")}`, server.url));
      expect(refused.status).toBe(400);
    } finally {
      await upstream.stop(true);
    }
  });
});

describe("startup flags and modes", () => {
  test("a default localhost server does not advertise network URLs", async () => {
    const local = await spawnServe(["--port", "0"], { env: { SLATE_PROJECTS: workspace } });
    try {
      const response = await fetch(new URL("api/network", local.url));
      const info = (await response.json()) as { localUrl: string; networkUrls: string[]; shared: boolean };
      expect(info.localUrl).toBe(local.url);
      expect(info.networkUrls).toEqual([]);
      expect(info.shared).toBe(false);
      expect(local.output()).toContain("Network: off (run with --host to test on other devices)");
    } finally {
      await local.stop();
    }
  });

  test("--help prints usage and exits cleanly", () => {
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, "../..", "serve.ts"), "--help"], {
      env: process.env,
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });
    expect(result.exitCode).toBe(0);
    const output = result.stdout.toString();
    expect(output).toContain("Usage: bun run dev");
    expect(output).toContain("--host");
    expect(output).toContain("--port");
  });

  test("an invalid port fails instead of silently binding another port", () => {
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, "../..", "serve.ts"), "--port", "nope"], {
      env: process.env,
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr.toString()).toContain("invalid port");
  });
});
