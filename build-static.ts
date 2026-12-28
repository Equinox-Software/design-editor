// Static export of the design editor for hosting without a Bun server.
// Bundles the client, copies the shell and pre-renders the docs the Docs tab
// fetches from /api/docs; vercel.json rewrites keep those URLs unchanged.
// Run: bun run build

import { cp, mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { listDocs, readDoc } from "./docs-server.ts";

const root = import.meta.dir;
const out = resolve(root, "dist");

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "docs"), { recursive: true });

const build = await Bun.build({
  entrypoints: [join(root, "src/main.ts")],
  target: "browser",
  minify: true,
});
if (!build.success) {
  for (const log of build.logs) console.error(String(log));
  process.exit(1);
}
await Bun.write(join(out, "app.js"), build.outputs[0]);

await Bun.write(join(out, "index.html"), Bun.file(join(root, "index.html")));
await Bun.write(join(out, "styles.css"), Bun.file(join(root, "styles.css")));
await Bun.write(join(out, "favicon.svg"), Bun.file(join(root, "favicon.svg")));
// The icon catalogs are data, not code: the browser fetches them on demand.
await cp(join(root, "data"), join(out, "data"), { recursive: true });
await cp(join(root, "docs", "assets"), join(out, "docs", "assets"), { recursive: true });

const entries = await listDocs();
await Bun.write(join(out, "docs", "index.json"), `${JSON.stringify(entries, null, 2)}\n`);
for (const { slug } of entries) {
  const markdown = await readDoc(slug);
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

console.log(
  `static editor in ${out}: app.js, index.html, styles.css, ${entries.length} docs pages, vercel.json`
);
