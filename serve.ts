// Static server for the design editor with on-the-fly TypeScript bundling.
// Run: bun run dev   (PORT=xxxx to pin a port)

import { join, resolve, sep } from "node:path";
import { handleDocsRequest } from "./docs-server.ts";
import { handleLiveRequest } from "./live-server.ts";
import { handleProjectsRequest } from "./project-server.ts";

const root = import.meta.dir;
/** The files and folders the page may load; the rest of the repository stays private. */
const PAGE_FILES = ["index.html", "styles.css", "company-theme.json", "company-theme.example.json", "data", "samples", "docs/assets"];
let cached: { js: Uint8Array<ArrayBuffer>; stamp: string } | null = null;

/** Changes whenever a source file is added, removed or saved. */
async function sourceStamp(): Promise<string> {
  const stamps: string[] = [];
  for await (const file of new Bun.Glob("**/*.{ts,json}").scan({ cwd: join(root, "src") })) {
    stamps.push(`${file}:${Bun.file(join(root, "src", file)).lastModified}`);
  }
  return stamps.sort().join("|");
}

/** The client bundle, minified and gzipped, rebuilt only after a source changed. */
async function bundle(): Promise<Uint8Array<ArrayBuffer>> {
  const stamp = await sourceStamp();
  if (cached?.stamp === stamp) return cached.js;
  const build = await Bun.build({
    entrypoints: [join(root, "src/main.ts")],
    target: "browser",
    // Names stay readable for debugging in the browser.
    minify: { whitespace: true, syntax: true },
  });
  if (!build.success) {
    const details = build.logs.map((log) => String(log)).join("\n");
    throw new Error(details || "build failed");
  }
  const js = Bun.gzipSync(await build.outputs[0].arrayBuffer());
  cached = { js, stamp };
  return js;
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 0),
  async fetch(request) {
    const url = new URL(request.url);
    const path = decodeURIComponent(url.pathname);

    if (path === "/app.js") {
      try {
        return new Response(await bundle(), { headers: { "content-type": "application/javascript; charset=utf-8", "content-encoding": "gzip" } });
      } catch (error) {
        return new Response(`console.error(${JSON.stringify(String(error))});`, {
          headers: { "content-type": "application/javascript; charset=utf-8" },
        });
      }
    }

    const docs = await handleDocsRequest(path);
    if (docs) return docs;

    const live = await handleLiveRequest(request);
    if (live) return live;

    const projects = await handleProjectsRequest(request);
    if (projects) return projects;

    const wanted = path === "/" ? "/index.html" : path;
    const filePath = resolve(join(root, wanted.slice(1)));
    if (!PAGE_FILES.some((entry) => filePath === join(root, entry) || filePath.startsWith(join(root, entry) + sep))) {
      return new Response("Not found", { status: 404 });
    }
    const file = Bun.file(filePath);
    if (await file.exists()) {
      const type = wanted.endsWith(".css") ? "text/css" : wanted.endsWith(".html") ? "text/html" : wanted.endsWith(".slate") ? "text/plain" : undefined;
      return new Response(file, type ? { headers: { "content-type": `${type}; charset=utf-8` } } : undefined);
    }
    return new Response("Not found", { status: 404 });
  },
});

console.log(`design editor on ${server.url}`);
