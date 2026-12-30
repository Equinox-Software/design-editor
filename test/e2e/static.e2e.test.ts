import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { buildStatic } from "../../scripts/build-static.ts";
import { listDocs } from "../../workspace/docs.ts";
import { smokeServer } from "../../scripts/smoke.ts";
import { readPublished } from "../../src/core/product/updates.ts";
import { REPO_ROOT, serveStaticExport, type StaticHost } from "./e2e-utils.ts";
import { parseIconSet } from "../../src/core/icons/icon-set.ts";

setDefaultTimeout(60_000);

let out = "";
let host: StaticHost;
let pages = 0;

beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), "slate-static-e2e-"));
  const result = await buildStatic({ out, quiet: true });
  pages = result.pages;
  host = await serveStaticExport(out);
});

afterAll(async () => {
  await host?.stop();
  await rm(out, { recursive: true, force: true });
});

describe("static export", () => {
  test("contains the full shell, bundle, icons, data and docs", async () => {
    for (const file of [
      "index.html",
      "styles.css",
      "app.js",
      "favicon.svg",
      "vercel.json",
      "docs/index.json",
      "docs/assets/slate-lockup.svg",
      "data/icons-ic.json.gz",
    ]) {
      const info = await stat(join(out, file));
      expect(info.size).toBeGreaterThan(0);
    }
    const bundle = await readFile(join(out, "app.js"), "utf8");
    expect(bundle.length).toBeGreaterThan(20_000);
    expect(bundle).not.toStartWith("console.error(");
    const lines = bundle.split("\n").length;
    expect(lines).toBeLessThan(400);
  });

  test("the exported index.html is a self-contained single file", async () => {
    const html = await readFile(join(out, "index.html"), "utf8");
    expect(html).toContain("<style>");
    expect(html).toContain("--brand-cobalt");
    expect(html).toContain('rel="icon" href="data:image/svg+xml;base64,');
    expect(html).not.toContain('href="./styles.css"');
    expect(html).not.toContain('src="./app.js"');
    expect(html).not.toContain('src="./favicon.svg"');
    expect(html).toMatch(/^\s*<script id="slate-embedded-assets">/m);
    const assetsMatch = html.match(/<script id="slate-embedded-assets">globalThis\.__SLATE_ASSETS__ = ([\s\S]*?);<\/script>/);
    expect(assetsMatch).toBeTruthy();
    const assets = JSON.parse(assetsMatch![1]) as {
      muiIconsGzipBase64: string;
      docs: { entries: Array<{ slug: string; title: string }>; pages: Record<string, string> };
    };
    expect(assets.docs.entries).toHaveLength(pages);
    expect(assets.docs.entries.some((entry) => entry.slug === "README")).toBe(true);
    expect(assets.docs.pages.README).toContain("# Slate design editor documentation");
    expect(assets.docs.pages.changelog).toContain("## 2026-12-28");
    expect(assets.muiIconsGzipBase64.length).toBeGreaterThan(100_000);
    const gzip = Buffer.from(assets.muiIconsGzipBase64, "base64");
    const mui = parseIconSet(new TextDecoder().decode(Bun.gunzipSync(gzip)));
    expect(Object.keys(mui.icons).length).toBeGreaterThan(2000);
    // The inline module keeps its own script tags escaped.
    const inline = html.slice(html.indexOf('<script type="module">'));
    expect(inline).toContain("<\\/script");
  });

  test("keeps the page within its budgets", async () => {
    const page = await readFile(join(out, "index.html"), "utf8");
    const { muiIconsGzipBase64 } = JSON.parse(/globalThis\.__SLATE_ASSETS__ = ([\s\S]*?);<\/script>/.exec(page)![1]) as { muiIconsGzipBase64: string };
    const fonts = [...page.matchAll(/url\("data:font\/woff2;base64,([^"]+)"\)/g)].reduce((sum, [, data]) => sum + data.length, 0);
    const sizes = {
      script: (await stat(join(out, "app.js"))).size,
      styles: (await stat(join(out, "styles.css"))).size,
      icons: muiIconsGzipBase64.length,
      fonts,
      page: Buffer.byteLength(page),
    };
    const budgets = { script: 1_100_000, styles: 300_000, icons: 1_500_000, fonts: 600_000, page: 3_850_000 };
    for (const [part, size] of Object.entries(sizes)) expect(size, part).toBeWithin(1, budgets[part as keyof typeof budgets]);
  });

  test("comes out the same when it is built again", async () => {
    const again = await mkdtemp(join(tmpdir(), "slate-static-again-"));
    try {
      await buildStatic({ out: again, quiet: true });
      const hashes = async (folder: string): Promise<string[]> =>
        Promise.all(
          (await readdir(folder, { recursive: true, withFileTypes: true }))
            .filter((entry) => entry.isFile())
            .map((entry) => join(entry.parentPath, entry.name))
            .sort()
            .map(
              async (path) =>
                `${relative(folder, path)} ${createHash("sha256")
                  .update(await readFile(path))
                  .digest("hex")}`,
            ),
        );
      expect(await hashes(again)).toEqual(await hashes(out));
    } finally {
      await rm(again, { recursive: true, force: true });
    }
  });

  test("pre-renders every documentation page and the Vercel rewrites", async () => {
    const entries = await listDocs(join(REPO_ROOT, "docs"));
    expect(pages).toBe(entries.length);
    const index = JSON.parse(await readFile(join(out, "docs/index.json"), "utf8")) as Array<{ slug: string; title: string }>;
    expect(index).toEqual(entries);
    for (const entry of index) {
      const markdown = await readFile(join(out, "docs", `${entry.slug}.md`), "utf8");
      expect(markdown.length).toBeGreaterThan(20);
    }
    const vercel = JSON.parse(await readFile(join(out, "vercel.json"), "utf8")) as { rewrites: Array<{ source: string; destination: string }> };
    expect(vercel.rewrites).toEqual([
      { source: "/api/docs", destination: "/docs/index.json" },
      { source: "/api/docs/:slug", destination: "/docs/:slug.md" },
    ]);
  });

  test("announces its version for pages that look for updates", async () => {
    const [page, version, changelog] = await Promise.all(["index.html", "version.json", "changelog.md"].map((file) => readFile(join(out, file), "utf8")));
    const published = readPublished(JSON.parse(version))!;
    expect(published).toMatchObject({ size: Buffer.byteLength(page), sha256: createHash("sha256").update(page).digest("hex") });
    expect(page).toContain(`"build":{"commit":"${published.commit}","date":"${published.date}"`);
    expect(changelog).toStartWith("# Changelog");
  });

  test("passes the static smoke contract", async () => {
    const result = await smokeServer(host.url, { projects: false, server: false });
    expect(result.checks.length).toBeGreaterThanOrEqual(7);
  });

  test("serves docs through the rewrite table", async () => {
    const response = await fetch(new URL("api/docs/changelog", host.url));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(await response.text()).toContain("## 2026-12-28");
    const index = await fetch(new URL("api/docs", host.url));
    expect(index.headers.get("content-type")).toContain("application/json");
    const docs = (await index.json()) as Array<{ slug: string }>;
    expect(docs.some((entry) => entry.slug === "development")).toBe(true);
  });

  test("has no server-only APIs and blocks path escapes", async () => {
    for (const path of ["api/projects", "api/network", "api/live/bridge.js", "api/fs/browse"]) {
      const response = await fetch(new URL(path, host.url));
      expect(response.status).toBe(404);
    }
    expect((await fetch(new URL("..%2Fpackage.json", host.url))).status).toBe(404);
    expect((await fetch(new URL("docs/..%2Fpackage.json", host.url))).status).toBe(404);
  });

  test("the bundled client still has the identity and shared helpers", async () => {
    const bundle = await readFile(join(out, "app.js"), "utf8");
    expect(bundle).toContain("api/network");
    expect(bundle).toContain("Share on local network");
    expect(bundle).toContain("favicon.svg");
    expect(bundle).toContain("insp-empty-hint");
    expect(bundle).toContain("settings-sidebar");
    expect(bundle).toContain("Search settings");
  });

  test("requires a fresh source tree to rebuild cleanly", async () => {
    const second = await mkdtemp(join(tmpdir(), "slate-static-e2e-2-"));
    try {
      const result = await buildStatic({ out: second, quiet: true });
      expect(result.pages).toBe(pages);
      for (const file of ["index.html", "app.js", "styles.css", "favicon.svg", "vercel.json", "docs/index.json"]) {
        expect((await stat(join(second, file))).size).toBeGreaterThan(0);
      }
      // A stale file from an older export is removed by the clean rebuild.
      await Bun.write(join(second, "stale.txt"), "old");
      await buildStatic({ out: second, quiet: true });
      await expect(stat(join(second, "stale.txt"))).rejects.toThrow();
    } finally {
      await rm(second, { recursive: true, force: true });
    }
  });
});
