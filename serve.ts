// Static server for the design editor with on-the-fly TypeScript bundling.
// Run: bun run dev   (PORT=xxxx to pin a port)

import { join, resolve, sep } from "node:path";
import { handleDocsRequest } from "./docs-server.ts";
import { handleLiveRequest } from "./live-server.ts";
import { handleProjectsRequest } from "./project-server.ts";
import { embeddedFile, isPackaged } from "./assets.ts";

const root = import.meta.dir;
/** The files and folders the page may load; the rest of the repository stays private. */
const PAGE_FILES = ["index.html", "styles.css", "favicon.svg", "company-theme.json", "company-theme.example.json", "data", "samples", "docs/assets"];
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

function staticType(path: string, fallback?: string): string | undefined {
  if (path.endsWith(".css")) return "text/css; charset=utf-8";
  if (path.endsWith(".html")) return "text/html; charset=utf-8";
  if (path.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (path.endsWith(".json")) return "application/json; charset=utf-8";
  if (path.endsWith(".slate") || path.endsWith(".md") || path.endsWith(".txt")) return "text/plain; charset=utf-8";
  if (path.endsWith(".svg")) return "image/svg+xml";
  return fallback;
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 0),
  async fetch(request) {
    const url = new URL(request.url);
    const path = decodeURIComponent(url.pathname);

    if (path === "/app.js") {
      const embedded = embeddedFile("app.js");
      if (embedded) return new Response(embedded, { headers: { "content-type": "application/javascript; charset=utf-8" } });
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
    const embedded = embeddedFile(wanted.slice(1));
    if (embedded) {
      const type = staticType(wanted, embedded.type);
      return new Response(embedded, type ? { headers: { "content-type": type } } : undefined);
    }
    const filePath = resolve(join(root, wanted.slice(1)));
    if (!PAGE_FILES.some((entry) => filePath === join(root, entry) || filePath.startsWith(join(root, entry) + sep))) {
      return new Response("Not found", { status: 404 });
    }
    const file = Bun.file(filePath);
    if (await file.exists()) {
      const type = staticType(wanted);
      return new Response(file, type ? { headers: { "content-type": type } } : undefined);
    }
    return new Response("Not found", { status: 404 });
  },
});

const url = `http://localhost:${server.port}/`;
console.log(`Slate design editor on ${url}`);
if (isPackaged() && process.env.SLATE_NO_OPEN !== "1") {
  const command = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["cmd", "/c", "start", "", url] : ["xdg-open", url];
  try {
    Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
  } catch {
    // The printed URL still works when no browser opener is installed.
  }
}
