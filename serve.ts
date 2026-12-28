// Static server for the design editor with on-the-fly TypeScript bundling.
// Run: bun run dev   (PORT=xxxx to pin a port)

import { join, resolve, sep } from "node:path";
import { networkInterfaces } from "node:os";
import { handleAgentRequest } from "./agent-server.ts";
import { handleAtlassianRequest } from "./atlassian.ts";
import { handleDocsRequest } from "./docs-server.ts";
import { handleLiveRequest } from "./live-server.ts";
import { handleProjectsRequest } from "./project-server.ts";
import { embeddedFile, isPackaged } from "./assets.ts";
import { buildServerNetworkInfo, isShareHostname, parseServerOptions } from "./src/network.ts";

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

const options = parseServerOptions(process.argv.slice(2), process.env);
if (options.help) {
  console.log([
    "Usage: bun run dev [options]",
    "",
    "Options:",
    "  --port <n>        Listen on this port (default: random, or PORT)",
    "  --host [address]  Share on the local network (default address 0.0.0.0)",
    "  --lan             Same as --host 0.0.0.0",
    "  --help            Show this help",
    "",
    "Environment:",
    "  PORT, HOST        Same as --port and --host",
  ].join("\n"));
  process.exit(0);
}

/** Non-internal IPv4 addresses on this machine, for the Network URLs. */
function lanAddresses(): string[] {
  const addresses: string[] = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) addresses.push(entry.address);
    }
  }
  return [...new Set(addresses)];
}

let listeningPort = options.port;
let server: ReturnType<typeof Bun.serve>;
server = Bun.serve({
  hostname: options.hostname,
  port: options.port,
  async fetch(request, self): Promise<Response> {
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

    if (path === "/api/network") {
      return Response.json(buildServerNetworkInfo(options.hostname, listeningPort, lanAddresses()), {
        headers: { "cache-control": "no-store" },
      });
    }

    const docs = await handleDocsRequest(path);
    if (docs) return docs;

    const live = await handleLiveRequest(request);
    if (live) return live;

    const address = self.requestIP(request)?.address ?? null;
    const local = (await handleAgentRequest(request, { address })) ?? (await handleAtlassianRequest(request, { address }));
    if (local) return local;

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

listeningPort = server.port ?? options.port;
const networkInfo = buildServerNetworkInfo(options.hostname, listeningPort, lanAddresses());
console.log("Slate design editor");
console.log(`  Local:   ${networkInfo.localUrl}`);
if (networkInfo.networkUrls.length > 0) {
  for (const networkUrl of networkInfo.networkUrls) console.log(`  Network: ${networkUrl}`);
  console.log("  Shared on your local network - anyone on this network can open the editor and its workspace.");
} else if (isShareHostname(options.hostname)) {
  console.log("  Network: no local network address found");
} else {
  console.log("  Network: off (run with --host to test on other devices)");
}
if (isPackaged() && process.env.SLATE_NO_OPEN !== "1") {
  const url = networkInfo.localUrl;
  const command = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["cmd", "/c", "start", "", url] : ["xdg-open", url];
  try {
    Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
  } catch {
    // The printed URL still works when no browser opener is installed.
  }
}
