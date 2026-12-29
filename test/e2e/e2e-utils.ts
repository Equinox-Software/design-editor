// Shared helpers for the end-to-end tests (not a test file itself).

import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

export const REPO_ROOT = resolve(import.meta.dir, "../..");

export interface RunningServe {
  proc: ReturnType<typeof Bun.spawn>;
  url: string;
  output: () => string;
  stop: () => Promise<void>;
}

/** Starts serve.ts on a random port and resolves its Local URL. */
export async function spawnServe(
  args: string[] = [],
  options: { env?: Record<string, string | undefined>; cwd?: string; timeoutMs?: number } = {},
): Promise<RunningServe> {
  const proc = Bun.spawn([process.execPath, join(REPO_ROOT, "serve.ts"), ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    env: { ...process.env, SLATE_NO_OPEN: "1", SLATE_PROJECTS: join(tmpdir(), "slate-e2e-projects"), ...options.env },
    stdout: "pipe",
    stderr: "pipe",
  });
  let log = "";
  const decoder = new TextDecoder();
  let settled = false;
  let resolveUrl!: (url: string) => void;
  let rejectUrl!: (error: Error) => void;
  const ready = new Promise<string>((resolveReady, rejectReady) => {
    resolveUrl = (url) => {
      if (settled) return;
      settled = true;
      resolveReady(url);
    };
    rejectUrl = (error) => {
      if (settled) return;
      settled = true;
      rejectReady(error);
    };
  });
  const collect = async (stream: ReadableStream<Uint8Array> | null, isStdout: boolean): Promise<void> => {
    if (!stream) return;
    try {
      for await (const chunk of stream) {
        const text = decoder.decode(chunk, { stream: true });
        log += text;
        if (isStdout && !settled) {
          const match = log.match(/Local:\s*(https?:\/\/[^\s]+)/);
          if (match) resolveUrl(match[1]);
        }
      }
    } catch {
      // The stream closes when the process is stopped.
    }
  };
  void collect(proc.stdout as ReadableStream<Uint8Array>, true);
  void collect(proc.stderr as ReadableStream<Uint8Array>, false);
  void proc.exited.then((code) => {
    if (!settled) rejectUrl(new Error(`serve.ts exited with ${code}\n${log}`));
  });
  const timer = setTimeout(() => rejectUrl(new Error(`serve.ts did not start in time\n${log}`)), options.timeoutMs ?? 15_000);
  try {
    const url = await ready;
    return {
      proc,
      url,
      output: () => log,
      stop: async () => {
        try {
          proc.kill();
        } catch {
          // Already exited.
        }
        await proc.exited.catch(() => {});
      },
    };
  } catch (error) {
    try {
      proc.kill();
    } catch {
      // Already exited.
    }
    await proc.exited.catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".md": "text/markdown; charset=utf-8",
  ".gz": "application/gzip",
  ".png": "image/png",
};

export interface StaticHost {
  url: string;
  stop: () => Promise<void>;
}

/** Serves a static export using its vercel.json rewrites, like the deployed site. */
export async function serveStaticExport(outDir: string): Promise<StaticHost> {
  const root = resolve(outDir);
  const config = (await Bun.file(join(root, "vercel.json")).json()) as { rewrites: Array<{ source: string; destination: string }> };
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      let path = decodeURIComponent(url.pathname);
      for (const rewrite of config.rewrites) {
        if (rewrite.source.endsWith("/:slug")) {
          const prefix = rewrite.source.slice(0, -"/:slug".length) + "/";
          if (path.startsWith(prefix)) {
            const slug = path.slice(prefix.length);
            if (slug && !slug.includes("/")) {
              path = rewrite.destination.replace(":slug", slug);
              break;
            }
          }
        } else if (path === rewrite.source) {
          path = rewrite.destination;
          break;
        }
      }
      if (path === "/") path = "/index.html";
      const file = resolve(join(root, path.slice(1)));
      if (!file.startsWith(root + sep)) return new Response("Not found", { status: 404 });
      const blob = Bun.file(file);
      if (!(await blob.exists())) return new Response("Not found", { status: 404 });
      const ext = file.slice(file.lastIndexOf("."));
      return new Response(blob, { headers: { "content-type": MIME[ext] ?? "application/octet-stream" } });
    },
  });
  return {
    url: `http://localhost:${server.port}/`,
    stop: async () => {
      server.stop(true);
    },
  };
}
