// Static export of the design editor for hosting without a Bun server.
// Bundles the client, writes the usual asset files and docs, and also emits a
// self-contained `index.html` (inline styles, client, favicon, docs and the
// MUI icon catalog) that can be opened directly from disk or handed around as
// one file. `vercel.json` rewrites keep the docs URLs working when hosted.
// Run: bun run build

import type { BunPlugin } from "bun";
import { cp, mkdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { readStylesheet } from "../server/stylesheet.ts";
import { createHelper } from "./updates/helper.ts";
import { readPublicKey } from "./signing-key.ts";
import { listDocs, readDoc } from "../workspace/docs.ts";
import { type BuildInfo, type PublishedVersion, UPDATE_BRANCH } from "../src/core/product/updates.ts";
import { withoutPassword } from "../src/shared/git-hosts.ts";

export interface StaticBuildOptions {
  /** Repository root to build from. */
  root?: string;
  /** Output folder, defaults to `<root>/dist`. */
  out?: string;
  /** Tells the page where this computer saves downloads. Leave it out for a page that others get. */
  downloads?: string;
  /** Suppress the summary line (used by tests). */
  quiet?: boolean;
}

export interface StaticBuildResult {
  out: string;
  pages: number;
}

/** The commit the files come from, and where newer builds are published. */
async function readBuildInfo(root: string): Promise<BuildInfo> {
  const git = async (...args: string[]): Promise<string> => {
    try {
      return (await Bun.$`git -C ${root} ${args}`.quiet()).text().trim();
    } catch {
      return "";
    }
  };
  const [head, origin, key] = await Promise.all([git("log", "-1", "--format=%H %cI"), git("remote", "get-url", "origin"), readPublicKey(root)]);
  const [commit, date] = head.split(" ");
  return {
    commit,
    date: new Date(date ?? Date.now()).toISOString(),
    source: { url: process.env.SLATE_UPDATE_URL?.trim() || withoutPassword(origin), branch: process.env.SLATE_UPDATE_BRANCH?.trim() || UPDATE_BRANCH },
    ...(key && { key }),
  };
}

/** Makes a value safe to embed inside an inline <script>. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Keeps bundle text from closing its own inline script tag. */
function inlineScript(source: string): string {
  return source.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "\\x3c!--");
}

function replaceOnce(source: string, from: string, to: string): string {
  const at = source.indexOf(from);
  if (at < 0) throw new Error(`index.html is missing ${from}`);
  return source.slice(0, at) + to + source.slice(at + from.length);
}

/** Fonts as data URLs, for the page that has no files beside it. */
async function inlineFonts(root: string, styles: string): Promise<string> {
  let inlined = styles;
  for (const [url, path] of styles.matchAll(/url\("(fonts\/[^"]+)"\)/g)) {
    inlined = inlined.replace(url, `url("data:font/woff2;base64,${Buffer.from(await Bun.file(join(root, path)).arrayBuffer()).toString("base64")}")`);
  }
  return inlined;
}

/** Paraglide repeats the choice of the language in every message; sharing it makes the bundle about a tenth smaller. */
const sharedMessageChoice: BunPlugin = {
  name: "shared-message-choice",
  setup(build) {
    build.onLoad({ filter: /[\\/]paraglide[\\/]messages[\\/]_index\.js$/ }, async ({ path }) => {
      const messages = (await Bun.file(path).text()).replace(
        /\(\(inputs(?: = \{\})?, options = \{\}\) => \{\s*const locale = [^\n]+\s*if \(locale === "de"\) return (__de\.\w+)\(inputs\)\s*return (__en\.\w+)\(inputs\)\s*\}\)/g,
        "/* @__PURE__ */ __choose($1, $2)",
      );
      const choose =
        'function __choose(de, en) { return (inputs = {}, options = {}) => ((experimentalStaticLocale ?? options.locale ?? getLocale()) === "de" ? de : en)(inputs); }';
      return { contents: `${messages}\n${choose}`, loader: "js" };
    });
  },
};

/** Writes the static editor export into `out`; safe to import from tests. */
export async function buildStatic(options: StaticBuildOptions = {}): Promise<StaticBuildResult> {
  const root = resolve(options.root ?? join(import.meta.dir, ".."));
  const out = resolve(options.out ?? join(root, "dist"));
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, "docs"), { recursive: true });

  const build = await Bun.build({
    entrypoints: [join(root, "src/main.ts")],
    target: "browser",
    minify: true,
    plugins: [sharedMessageChoice],
  });
  if (!build.success) {
    throw new Error(`client build failed\n${build.logs.map(String).join("\n")}`);
  }
  const bundle = await build.outputs[0].text();
  await Bun.write(join(out, "app.js"), bundle);

  const [shell, styles, favicon, iconBytes] = await Promise.all([
    Bun.file(join(root, "index.html")).text(),
    readStylesheet(root),
    Bun.file(join(root, "favicon.svg")).text(),
    Bun.file(join(root, "data", "icons-ic.json.gz")).arrayBuffer(),
  ]);
  await Bun.write(join(out, "styles.css"), styles);
  for (const file of ["favicon.svg", "sw.js", "manifest.webmanifest"]) await cp(join(root, file), join(out, file));
  for (const folder of ["icons", "fonts"]) await cp(join(root, folder), join(out, folder), { recursive: true });
  // The icon catalogs are data, not code: the browser fetches them on demand.
  await cp(join(root, "data"), join(out, "data"), { recursive: true });
  await cp(join(root, "docs", "assets"), join(out, "docs", "assets"), { recursive: true });

  const entries = await listDocs(join(root, "docs"));
  const pages: Record<string, string> = {};
  await Bun.write(join(out, "docs", "index.json"), `${JSON.stringify(entries, null, 2)}\n`);
  for (const { slug } of entries) {
    const markdown = await readDoc(slug, join(root, "docs"));
    if (markdown === null) throw new Error(`doc page "${slug}" is listed but not readable`);
    pages[slug] = markdown;
    await Bun.write(join(out, "docs", `${slug}.md`), markdown);
  }

  const vercel = {
    rewrites: [
      { source: "/api/docs", destination: "/docs/index.json" },
      { source: "/api/docs/:slug", destination: "/docs/:slug.md" },
    ],
  };
  await Bun.write(join(out, "vercel.json"), `${JSON.stringify(vercel, null, 2)}\n`);

  const faviconDataUrl = `data:image/svg+xml;base64,${Buffer.from(favicon, "utf8").toString("base64")}`;
  const info: BuildInfo = { ...(await readBuildInfo(root)), ...(options.downloads && { downloads: options.downloads }) };
  const assets = {
    build: info,
    muiIconsGzipBase64: Buffer.from(iconBytes).toString("base64"),
    docs: { entries, pages },
  };
  const start = await Bun.build({
    entrypoints: [join(root, "src/app/page-start.ts")],
    target: "browser",
    format: "iife",
    minify: true,
    define: { OWN_VERSION: JSON.stringify({ commit: info.commit, date: info.date }) },
  });
  // After the theme is set, so that the background is right while a kept page is read.
  let single = replaceOnce(shell, "</head>", `<script id="slate-page-start">${inlineScript((await start.outputs[0].text()).trim())}</script>\n  </head>`);
  single = replaceOnce(
    single,
    '<link rel="icon" href="./favicon.svg" type="image/svg+xml" />',
    `<link rel="icon" href="${faviconDataUrl}" type="image/svg+xml" />`,
  );
  single = single.split('src="./favicon.svg"').join(`src="${faviconDataUrl}"`);
  single = replaceOnce(
    single,
    '<link rel="stylesheet" href="./styles.css" />',
    `<style>\n${(await inlineFonts(root, styles)).replace(/<\/style/gi, "<\\/style")}\n</style>`,
  );
  single = replaceOnce(
    single,
    '<script type="module" src="./app.js"></script>',
    `<script id="slate-embedded-assets">globalThis.__SLATE_ASSETS__ = ${scriptJson(assets)};</script>\n    <script type="module">\n${inlineScript(bundle)}\n    </script>`,
  );
  await Bun.write(join(out, "index.html"), single);
  const { commit, date } = info;
  const version: PublishedVersion = { commit, date, sha256: new Bun.CryptoHasher("sha256").update(single).digest("hex"), size: Buffer.byteLength(single) };
  await Bun.write(join(out, "version.json"), `${JSON.stringify(version, null, 2)}\n`);
  await Bun.write(join(out, "changelog.md"), pages.changelog);

  if (!options.quiet) {
    console.log(`static editor in ${out}: self-contained index.html, app.js, styles.css, ${entries.length} docs pages, vercel.json`);
  }
  return { out, pages: entries.length };
}

if (import.meta.main) {
  try {
    if (process.env.CI) await buildStatic();
    else {
      await buildStatic({ downloads: join(homedir(), "Downloads") });
      await createHelper(join(import.meta.dir, "..")).show();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
