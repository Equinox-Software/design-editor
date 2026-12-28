// Static export of the design editor for hosting without a Bun server.
// Bundles the client, copies the shell and pre-renders the docs the Docs tab
// fetches from /api/docs; vercel.json rewrites keep those URLs unchanged.
// Run: bun run build

import { cp, mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { listDocs, readDoc } from "./docs-server.ts";

export interface StaticBuildOptions {
  /** Repository root to build from. */
  root?: string;
  /** Output folder, defaults to `<root>/dist`. */
  out?: string;
  /** Suppress the summary line (used by tests). */
  quiet?: boolean;
}

export interface StaticBuildResult {
  out: string;
  pages: number;
}

/** Writes the static editor export into `out`; safe to import from tests. */
export async function buildStatic(options: StaticBuildOptions = {}): Promise<StaticBuildResult> {
  const root = resolve(options.root ?? import.meta.dir);
  const out = resolve(options.out ?? join(root, "dist"));
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, "docs"), { recursive: true });

  const build = await Bun.build({
    entrypoints: [join(root, "src/main.ts")],
    target: "browser",
    minify: true,
  });
  if (!build.success) {
    throw new Error(`client build failed\n${build.logs.map(String).join("\n")}`);
  }
  await Bun.write(join(out, "app.js"), build.outputs[0]);

  await Bun.write(join(out, "index.html"), Bun.file(join(root, "index.html")));
  for (const file of ["styles.css", "favicon.svg", "sw.js", "manifest.webmanifest"]) await Bun.write(join(out, file), Bun.file(join(root, file)));
  for (const folder of ["icons", "fonts"]) await cp(join(root, folder), join(out, folder), { recursive: true });
  // The icon catalogs are data, not code: the browser fetches them on demand.
  await cp(join(root, "data"), join(out, "data"), { recursive: true });
  await cp(join(root, "docs", "assets"), join(out, "docs", "assets"), { recursive: true });

  const entries = await listDocs(join(root, "docs"));
  await Bun.write(join(out, "docs", "index.json"), `${JSON.stringify(entries, null, 2)}\n`);
  for (const { slug } of entries) {
    const markdown = await readDoc(slug, join(root, "docs"));
    if (markdown === null) throw new Error(`doc page "${slug}" is listed but not readable`);
    await Bun.write(join(out, "docs", `${slug}.md`), markdown);
  }

  const vercel = {
    rewrites: [
      { source: "/api/docs", destination: "/docs/index.json" },
      { source: "/api/docs/:slug", destination: "/docs/:slug.md" },
    ],
  };
  await Bun.write(join(out, "vercel.json"), `${JSON.stringify(vercel, null, 2)}\n`);

  if (!options.quiet) {
    console.log(
      `static editor in ${out}: app.js, index.html, styles.css, ${entries.length} docs pages, vercel.json`
    );
  }
  return { out, pages: entries.length };
}

if (import.meta.main) {
  try {
    await buildStatic();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
