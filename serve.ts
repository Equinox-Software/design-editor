// Static server for the design editor with on-the-fly TypeScript bundling.
// Run: bun run dev   (PORT=xxxx to pin a port)

import { join, resolve, sep } from "node:path";
import { handleDocsRequest } from "./docs-server.ts";
import { handleLiveRequest } from "./live-server.ts";
import { handleProjectsRequest } from "./project-server.ts";

const root = import.meta.dir;
/** The files and folders the page may load; the rest of the repository stays private. */
const PAGE_FILES = ["index.html", "styles.css", "company-theme.json", "company-theme.example.json", "data", "samples"];
let cached: { js: string; at: number } | null = null;

async function bundle(): Promise<string> {
  if (cached && Date.now() - cached.at < 500) return cached.js;
  const build = await Bun.build({
    entrypoints: [join(root, "src/main.ts")],
    target: "browser",
  });
  if (!build.success) {
    const details = build.logs.map((log) => String(log)).join("\n");
    throw new Error(details || "build failed");
  }
  const js = await build.outputs[0].text();
  cached = { js, at: Date.now() };
  return js;
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 0),
  async fetch(request) {
    const url = new URL(request.url);
    const path = decodeURIComponent(url.pathname);

    if (path === "/app.js") {
      try {
        return new Response(await bundle(), { headers: { "content-type": "application/javascript; charset=utf-8" } });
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
