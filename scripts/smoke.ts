// End-to-end smoke checks for a running Slate server or a packaged desktop
// executable. Used by the release workflow on every target and by the e2e
// tests, so the same contract is proven on Windows, Linux, macOS and dev.
// Run: bun run scripts/smoke.ts http://localhost:4500/
//      bun run scripts/smoke.ts --exe dist/package/Slate-windows-x64.exe --host

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export interface SmokeOptions {
  /** Check the workspace/project API. Defaults to true. */
  projects?: boolean;
  /** Check the server-only /api/network and Live endpoints. Defaults to true. */
  server?: boolean;
  /** Require the server to advertise a LAN address. */
  requireNetwork?: boolean;
}

export interface SmokeResult {
  url: string;
  checks: string[];
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Smoke check failed: ${message}`);
}

/** Runs the shared HTTP smoke checks against a Slate server or static host. */
export async function smokeServer(input: string, options: SmokeOptions = {}): Promise<SmokeResult> {
  const projects = options.projects ?? true;
  const server = options.server ?? true;
  const base = new URL(input);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  const checks: string[] = [];
  const pass = (message: string): void => void checks.push(message);
  const url = (path: string): URL => new URL(path, base);
  const get = async (path: string, init?: RequestInit): Promise<Response> => {
    const response = await fetch(url(path), init);
    return response;
  };
  const textOf = async (path: string, init?: RequestInit): Promise<string> => {
    const response = await get(path, init);
    assert(response.status === 200, `${path} should answer 200, got ${response.status}`);
    return await response.text();
  };

  const index = await get("");
  assert(index.status === 200, `/ should answer 200, got ${index.status}`);
  assert((index.headers.get("content-type") ?? "").includes("text/html"), "/ should be HTML");
  const html = await index.text();
  assert(html.includes('id="app"'), "index.html should contain the app shell");
  assert(html.includes('rel="icon"') && (html.includes("favicon.svg") || html.includes("data:image/svg+xml")), "index.html should link the favicon");
  const linkedAssets = html.includes("app.js") && html.includes("styles.css");
  const inlineAssets = html.includes("<style") && html.includes('type="module"') && html.includes("__SLATE_ASSETS__");
  assert(linkedAssets || inlineAssets, "index.html should be self-contained or load the client bundle and styles");
  assert(html.includes("brand-lockup") && html.includes("Slate"), "index.html should contain the Slate brand");
  pass("index.html shell, brand and asset links");

  const css = await textOf("styles.css");
  assert(css.includes("--brand-cobalt") && css.includes(".brand-lockup"), "styles.css should contain the brand system");
  assert(css.includes("--accent") && css.includes("prefers-reduced-motion"), "styles.css should contain theme and reduced-motion rules");
  pass("styles.css brand and theme rules");

  const jsResponse = await get("app.js");
  assert(jsResponse.status === 200, `app.js should answer 200, got ${jsResponse.status}`);
  assert((jsResponse.headers.get("content-type") ?? "").includes("javascript"), "app.js should be JavaScript");
  const js = await jsResponse.text();
  assert(js.length > 20_000, `app.js should contain the full bundle (got ${js.length} bytes)`);
  assert(!js.trimStart().startsWith("console.error("), "app.js should be a built bundle, not a bundling error");
  assert(js.includes("api/docs") && js.includes("localStorage"), "app.js should contain the editor client");
  pass("app.js client bundle");

  const iconResponse = await get("favicon.svg");
  assert(iconResponse.status === 200, `favicon.svg should answer 200, got ${iconResponse.status}`);
  assert((iconResponse.headers.get("content-type") ?? "").includes("image/svg+xml"), "favicon.svg should be SVG");
  assert((await iconResponse.text()).includes("<svg"), "favicon.svg should be a valid SVG document");
  pass("favicon.svg");

  const icons = await get("data/icons-ic.json.gz");
  assert(icons.status === 200, `data/icons-ic.json.gz should answer 200, got ${icons.status}`);
  assert((await icons.arrayBuffer()).byteLength > 10_000, "MUI icon catalog should be non-empty");
  pass("MUI icon catalog asset");

  const docsResponse = await get("api/docs");
  assert(docsResponse.status === 200, `/api/docs should answer 200, got ${docsResponse.status}`);
  const docs = (await docsResponse.json()) as Array<{ slug: string; title: string }>;
  assert(Array.isArray(docs) && docs.length >= 10, "docs index should list the documentation pages");
  for (const slug of ["README", "design-editor", "changelog", "development"]) {
    assert(
      docs.some((entry) => entry.slug === slug),
      `docs index should include ${slug}`,
    );
  }
  const readme = await textOf("api/docs/README");
  assert(readme.trimStart().startsWith("#"), "docs README should be Markdown");
  const designDoc = await textOf("api/docs/design-editor");
  assert(designDoc.includes("Visual identity"), "design-editor docs should include the visual identity section");
  const missingDoc = await get("api/docs/does-not-exist");
  assert(missingDoc.status === 404, "unknown docs page should return 404");
  pass("docs API and pages");

  const traversal = await get("..%2Fpackage.json");
  assert(traversal.status === 404, `path traversal should be refused, got ${traversal.status}`);
  pass("static path traversal refused");

  if (server) {
    const networkResponse = await get("api/network");
    assert(networkResponse.status === 200, `/api/network should answer 200, got ${networkResponse.status}`);
    const network = (await networkResponse.json()) as { localUrl?: string; networkUrls?: string[]; shared?: boolean };
    assert(typeof network.localUrl === "string" && network.localUrl.startsWith("http"), "api/network should return a localUrl");
    assert(Array.isArray(network.networkUrls), "api/network should return networkUrls");
    if (options.requireNetwork) {
      assert(network.shared === true && network.networkUrls!.length > 0, "api/network should advertise a LAN address when started with --host");
    }
    pass("api/network");

    const bridge = await textOf("api/live/bridge.js");
    assert(bridge.includes("slate-live"), "live bridge script should contain the channel name");
    assert(!/^\s*import\s/m.test(bridge), "live bridge should be a classic script");
    const blocked = await get(`api/live/proxy?url=${encodeURIComponent("http://example.com/")}`);
    assert(blocked.status === 400, "live proxy should refuse external URLs");
    pass("live bridge and proxy guard");
  }

  if (projects) {
    const listed = await get("api/projects");
    assert(listed.status === 200, `/api/projects should answer 200, got ${listed.status}`);
    const workspace = (await listed.json()) as { root: string; templates: unknown[]; projects: Array<{ name: string }> };
    assert(typeof workspace.root === "string" && workspace.root.length > 0, "api/projects should report its workspace root");
    assert(workspace.templates.length > 0, "api/projects should list templates");
    pass("api/projects list");

    const name = `smoke-${Date.now().toString(36)}`;
    const createdResponse = await get("api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, template: "shop-flow" }),
    });
    assert(createdResponse.status === 201, `creating a project should answer 201, got ${createdResponse.status}`);
    const created = (await createdResponse.json()) as { name: string; files: Array<{ path: string }> };
    assert(created.name === name, "created project should have the requested name");
    assert(
      created.files.some((file) => file.path === "shop-flow.slate"),
      "template project should contain shop-flow.slate",
    );
    const path = "shop-flow.slate";
    const fileResponse = await get(`api/projects/${encodeURIComponent(name)}/file?path=${encodeURIComponent(path)}`);
    assert(fileResponse.status === 200, `reading the project file should answer 200, got ${fileResponse.status}`);
    const original = await fileResponse.text();
    const version = fileResponse.headers.get("x-slate-version");
    assert(Boolean(version), "project file response should carry x-slate-version");
    assert(original.includes("name "), "project file should be a .slate design");
    pass("project create and read");

    const changed = `${original}\n# smoke edit\n`;
    const savedResponse = await get(`api/projects/${encodeURIComponent(name)}/file?path=${encodeURIComponent(path)}`, {
      method: "PUT",
      headers: { "content-type": "text/plain", "x-slate-base": version ?? "none" },
      body: changed,
    });
    assert(savedResponse.status === 200, `saving a project file should answer 200, got ${savedResponse.status}`);
    const saved = (await savedResponse.json()) as { version?: { short?: string } | null; content?: string };
    assert(typeof saved.version?.short === "string" && saved.version.short.length >= 7, "save should return a new version");
    assert(saved.content !== version, "save should advance the content version");
    const reread = await textOf(`api/projects/${encodeURIComponent(name)}/file?path=${encodeURIComponent(path)}`);
    assert(reread === changed, "saved content should be read back");
    pass("project save round trip");

    const stale = await get(`api/projects/${encodeURIComponent(name)}/file?path=${encodeURIComponent(path)}`, {
      method: "PUT",
      headers: { "content-type": "text/plain", "x-slate-base": version ?? "old" },
      body: 'name "stale"',
    });
    assert(stale.status === 409, `saving with a stale base should conflict (409), got ${stale.status}`);
    pass("project conflict protection");

    const historyResponse = await get(`api/projects/${encodeURIComponent(name)}/history`);
    assert(historyResponse.status === 200, `project history should answer 200, got ${historyResponse.status}`);
    const history = (await historyResponse.json()) as { entries?: Array<{ hash?: string; subject?: string }> };
    assert(Array.isArray(history.entries) && history.entries.length >= 2, "project history should include create and save commits");
    pass("project git history");

    const escaped = await get(`api/projects/${encodeURIComponent(name)}/file?path=${encodeURIComponent("../escape.slate")}`, {
      method: "PUT",
      headers: { "content-type": "text/plain", "x-slate-base": "none" },
      body: 'name "escape"',
    });
    assert(escaped.status === 400, `path escape should be refused with 400, got ${escaped.status}`);
    const crossOrigin = await get("api/projects", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ name: "cross-origin" }),
    });
    assert(crossOrigin.status === 403, `cross-origin write should be refused with 403, got ${crossOrigin.status}`);
    pass("project API guards");
  }

  return { url: base.href, checks };
}

export interface ExecutableSmokeResult extends SmokeResult {
  log: string;
}

/** Starts a packaged executable in a temp workspace, checks it over HTTP and stops it. */
export async function smokeExecutable(
  executable: string,
  options: SmokeOptions & { args?: string[]; timeoutMs?: number } = {},
): Promise<ExecutableSmokeResult> {
  const exe = resolve(executable);
  const workspace = await mkdtemp(join(tmpdir(), "slate-smoke-"));
  const env = {
    ...process.env,
    SLATE_NO_OPEN: "1",
    SLATE_PROJECTS: workspace,
    PORT: "0",
    ...(exe.endsWith(".AppImage") && !process.env.APPIMAGE_EXTRACT_AND_RUN ? { APPIMAGE_EXTRACT_AND_RUN: "1" } : {}),
  };
  // An AppImage runs the app in a child process, which has to stop as well.
  const isPosix = process.platform !== "win32";
  const proc = Bun.spawn([exe, ...(options.args ?? [])], { env, stdout: "pipe", stderr: "pipe", detached: isPosix });
  const decoder = new TextDecoder();
  let log = "";
  let stdoutText = "";
  let settle: ((url: string) => void) | null = null;
  let fail: ((error: Error) => void) | null = null;
  const localUrl = new Promise<string>((resolveUrl, rejectUrl) => {
    settle = resolveUrl;
    fail = rejectUrl;
  });
  const collect = async (stream: ReadableStream<Uint8Array> | null, isStdout: boolean): Promise<void> => {
    if (!stream) return;
    for await (const chunk of stream) {
      const text = decoder.decode(chunk, { stream: true });
      log += text;
      if (isStdout) {
        stdoutText += text;
        const match = stdoutText.match(/Local:\s*(https?:\/\/[^\s]+)/);
        if (match && settle) {
          const done = settle;
          settle = null;
          done(match[1]);
        }
      }
    }
  };
  void collect(proc.stdout as ReadableStream<Uint8Array>, true);
  void collect(proc.stderr as ReadableStream<Uint8Array>, false);
  const timeoutMs = options.timeoutMs ?? 20_000;
  const timer = setTimeout(() => {
    if (fail) {
      const f = fail;
      fail = null;
      f(new Error(`Timed out after ${timeoutMs}ms waiting for the app to start.\n${log}`));
    }
  }, timeoutMs);
  try {
    const url = await Promise.race([
      localUrl,
      proc.exited.then((code) => {
        throw new Error(`App exited with code ${code} before it was ready.\n${log}`);
      }),
    ]);
    clearTimeout(timer);
    const result = await smokeServer(url, { ...options, requireNetwork: options.requireNetwork ?? options.args?.includes("--host") });
    return { ...result, log };
  } finally {
    clearTimeout(timer);
    try {
      if (isPosix) process.kill(-proc.pid);
      else proc.kill();
    } catch {
      // Already gone.
    }
    await proc.exited.catch(() => {});
    await rm(workspace, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const valueOf = (flag: string): string | null => {
    const at = args.indexOf(flag);
    if (at < 0) return null;
    const value = args[at + 1];
    if (!value || value.startsWith("-")) throw new Error(`${flag} needs a value`);
    return value;
  };
  const exe = valueOf("--exe");
  const host = args.includes("--host");
  const result = exe
    ? await smokeExecutable(exe, { args: host ? ["--host"] : [], requireNetwork: host, projects: true, server: true })
    : await smokeServer(args.find((arg) => !arg.startsWith("-")) ?? "http://localhost:4500/", { projects: true, server: true });
  for (const check of result.checks) console.log(`  ok  ${check}`);
  console.log(`Smoke passed for ${result.url}: ${result.checks.length} checks`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
