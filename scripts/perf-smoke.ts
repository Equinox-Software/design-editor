// Real-browser performance smoke test: starts Slate, opens it in a headless
// Chromium over the DevTools protocol and checks load, drag-frame and
// panel-switch budgets. Run: bun run perf:smoke

import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

export interface PerfBudgets {
  loadMs: number;
  dragMedianMs: number;
  dragMaxMs: number;
  panelMedianMs: number;
  panelMaxMs: number;
}

export const DEFAULT_BUDGETS: PerfBudgets = {
  loadMs: Number(process.env.PERF_SMOKE_LOAD_MS ?? 5000),
  dragMedianMs: Number(process.env.PERF_SMOKE_DRAG_MEDIAN_MS ?? 50),
  dragMaxMs: Number(process.env.PERF_SMOKE_DRAG_MAX_MS ?? 180),
  panelMedianMs: Number(process.env.PERF_SMOKE_PANEL_MEDIAN_MS ?? 160),
  panelMaxMs: Number(process.env.PERF_SMOKE_PANEL_MAX_MS ?? 500),
};

export interface PerfSample {
  loadMs: number;
  dragMedianMs: number;
  dragMaxMs: number;
  panelMedianMs: number;
  panelMaxMs: number;
}

export interface BudgetFailure {
  metric: keyof PerfBudgets;
  actual: number;
  budget: number;
}

export function checkBudgets(sample: PerfSample, budgets: PerfBudgets = DEFAULT_BUDGETS): BudgetFailure[] {
  const failures: BudgetFailure[] = [];
  for (const metric of Object.keys(budgets) as Array<keyof PerfBudgets>) {
    if (sample[metric] > budgets[metric]) failures.push({ metric, actual: sample[metric], budget: budgets[metric] });
  }
  return failures;
}

function candidatePaths(): string[] {
  const paths: string[] = [];
  for (const env of ["CHROME_PATH", "CHROMIUM_PATH", "BROWSER_PATH"]) {
    const value = process.env[env];
    if (value) paths.push(value);
  }
  const cache = join(homedir(), ".cache", "ms-playwright");
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).sort().reverse()) {
      if (dir.startsWith("chromium_headless_shell-")) {
        paths.push(join(cache, dir, "chrome-headless-shell-linux64", "chrome-headless-shell"));
        paths.push(join(cache, dir, "chrome-headless-shell-mac-arm64", "chrome-headless-shell"));
        paths.push(join(cache, dir, "chrome-headless-shell-mac-x64", "chrome-headless-shell"));
      } else if (dir.startsWith("chromium-")) {
        paths.push(join(cache, dir, "chrome-linux64", "chrome"));
        paths.push(join(cache, dir, "chrome-linux", "chrome"));
        paths.push(join(cache, dir, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"));
      }
    }
  }
  paths.push(
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  );
  return paths;
}

/** Locates a Chromium/Chrome binary, or null when the machine has none. */
export function findBrowser(): string | null {
  for (const candidate of candidatePaths()) if (candidate && existsSync(candidate)) return candidate;
  return null;
}

interface RunningServer {
  proc: ReturnType<typeof Bun.spawn>;
  url: string;
  stop(): Promise<void>;
}

async function startServer(): Promise<RunningServer> {
  const root = resolve(import.meta.dir, "..");
  const proc = Bun.spawn([process.execPath, join(root, "serve.ts"), "--port", "0"], {
    cwd: root,
    env: { ...process.env, SLATE_NO_OPEN: "1", SLATE_PROJECTS: join(tmpdir(), "slate-perf-projects") },
    stdout: "pipe",
    stderr: "pipe",
  });
  let log = "";
  const decoder = new TextDecoder();
  const url = await new Promise<string>((resolveUrl, rejectUrl) => {
    const timer = setTimeout(() => rejectUrl(new Error(`serve.ts did not start in time\n${log}`)), 20_000);
    const collect = async (stream: ReadableStream<Uint8Array> | null, watch: boolean): Promise<void> => {
      if (!stream) return;
      try {
        for await (const chunk of stream) {
          log += decoder.decode(chunk, { stream: true });
          if (!watch) continue;
          const match = log.match(/Local:\s*(https?:\/\/[^\s]+)/);
          if (match) {
            clearTimeout(timer);
            resolveUrl(match[1]);
            return;
          }
        }
      } catch {
        // Closed when the process stops.
      }
    };
    void collect(proc.stdout as ReadableStream<Uint8Array>, true);
    void collect(proc.stderr as ReadableStream<Uint8Array>, false);
    void proc.exited.then((code) => {
      clearTimeout(timer);
      rejectUrl(new Error(`serve.ts exited with ${code}\n${log}`));
    });
  });
  // Warm the bundle so the measured page load is not the first server compile.
  await fetch(new URL("app.js", url))
    .then((response) => response.arrayBuffer())
    .catch(() => {});
  return {
    proc,
    url,
    stop: async () => {
      try {
        proc.kill();
      } catch {
        // Already exited.
      }
      await proc.exited.catch(() => {});
    },
  };
}

interface CdpReply {
  id: number;
  result?: Record<string, unknown>;
  error?: { message?: string };
}

class CdpPage {
  private nextId = 1;
  private pending = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }>();
  private listeners = new Map<string, Array<(params: Record<string, unknown>) => void>>();

  constructor(private socket: WebSocket) {
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as CdpReply & { method?: string; params?: Record<string, unknown> };
      if (typeof message.id !== "number") {
        if (message.method) {
          for (const listener of this.listeners.get(message.method) ?? []) listener(message.params ?? {});
        }
        return;
      }
      const waiting = this.pending.get(message.id);
      if (!waiting) return;
      this.pending.delete(message.id);
      if (message.error) waiting.reject(new Error(message.error.message ?? "CDP error"));
      else waiting.resolve(message.result ?? {});
    });
  }

  waitFor(method: string, timeoutMs = 20_000): Promise<Record<string, unknown>> {
    return new Promise((resolveEvent, rejectEvent) => {
      const listener = (params: Record<string, unknown>): void => {
        clearTimeout(timer);
        const list = this.listeners.get(method) ?? [];
        this.listeners.set(
          method,
          list.filter((entry) => entry !== listener),
        );
        resolveEvent(params);
      };
      const timer = setTimeout(() => {
        const list = this.listeners.get(method) ?? [];
        this.listeners.set(
          method,
          list.filter((entry) => entry !== listener),
        );
        rejectEvent(new Error(`Timed out waiting for ${method}`));
      }, timeoutMs);
      this.listeners.set(method, [...(this.listeners.get(method) ?? []), listener]);
    });
  }

  static async connect(wsUrl: string): Promise<CdpPage> {
    const socket = new WebSocket(wsUrl);
    await new Promise<void>((resolveOpen, rejectOpen) => {
      socket.addEventListener("open", () => resolveOpen(), { once: true });
      socket.addEventListener("error", () => rejectOpen(new Error("Could not connect to DevTools")), { once: true });
    });
    const page = new CdpPage(socket);
    await page.send("Page.enable");
    await page.send("Runtime.enable");
    return page;
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    return new Promise((resolveReply, rejectReply) => {
      this.pending.set(id, { resolve: resolveReply, reject: rejectReply });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate<T>(expression: string): Promise<T> {
    const result = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails as { text?: string; exception?: { description?: string } };
      throw new Error(details.exception?.description ?? details.text ?? "Page evaluation failed");
    }
    return (result.result as { value: T }).value;
  }

  close(): void {
    this.socket.close();
  }
}

const MEASURE_PAGE = `(async () => {
  const raf = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const until = async (check, timeout = 15000) => {
    const start = performance.now();
    while (!check()) {
      if (performance.now() - start > timeout) throw new Error("Timed out waiting for the editor");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };
  await until(() => document.readyState === "complete");
  await until(() => document.querySelector("#viewport .node"));
  // A new browser is greeted with the news, which would lie over the canvas.
  await until(() => document.querySelector("dialog.whats-new[open]"));
  document.querySelector("dialog.whats-new .dialog-close").click();
  await until(() => !document.querySelector("dialog.whats-new"));
  await raf();
  await raf();
  const nav = performance.getEntriesByType("navigation")[0];
  const loadMs = nav && nav.loadEventEnd > 0 ? nav.loadEventEnd : performance.now();

  // Simulate a drag of a layer for a few frames and collect frame intervals.
  const target = document.querySelector("#viewport .node");
  const rect = target.getBoundingClientRect();
  const startX = rect.left + Math.min(rect.width / 2, 30);
  const startY = rect.top + Math.min(rect.height / 2, 30);
  const fire = (kind, node, x, y, buttons) => node.dispatchEvent(new PointerEvent(kind, {
    bubbles: true, cancelable: true, pointerId: 7, pointerType: "mouse", isPrimary: true,
    button: 0, buttons, clientX: x, clientY: y,
  }));
  fire("pointerdown", target, startX, startY, 1);
  const frames = [];
  let previous = performance.now();
  for (let step = 1; step <= 24; step += 1) {
    fire("pointermove", window, startX + step * 2, startY + step, 1);
    await raf();
    const now = performance.now();
    frames.push(now - previous);
    previous = now;
  }
  fire("pointerup", window, startX + 48, startY + 24, 0);
  await raf();
  const sortedFrames = frames.slice().sort((a, b) => a - b);
  const dragMedianMs = sortedFrames[Math.floor(sortedFrames.length / 2)];
  const dragMaxMs = sortedFrames[sortedFrames.length - 1];

  // Switch back and forth between Checks and Canvas, measuring to the next paint.
  const panelFrames = [];
  for (let round = 0; round < 5; round += 1) {
    for (const selector of ["#checks-open", "#tab-canvas"]) {
      const button = document.querySelector(selector);
      const started = performance.now();
      button.click();
      await raf();
      await raf();
      panelFrames.push(performance.now() - started);
    }
  }
  const sortedPanels = panelFrames.slice().sort((a, b) => a - b);
  return {
    loadMs,
    dragMedianMs,
    dragMaxMs,
    panelMedianMs: sortedPanels[Math.floor(sortedPanels.length / 2)],
    panelMaxMs: sortedPanels[sortedPanels.length - 1],
  };
})()`;

async function launchPage(browser: string, url: string, profile: string): Promise<{ proc: ReturnType<typeof Bun.spawn>; page: CdpPage }> {
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--hide-scrollbars",
    // A tab Chrome takes for hidden draws once a second.
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "--window-size=1440,900",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ];
  const proc = Bun.spawn([browser, ...args], { stdout: "pipe", stderr: "pipe" });
  let log = "";
  const decoder = new TextDecoder();
  const wsUrl = await new Promise<string>((resolveWs, rejectWs) => {
    const timer = setTimeout(() => rejectWs(new Error(`Chromium did not expose DevTools\n${log}`)), 20_000);
    const collect = async (): Promise<void> => {
      if (!proc.stderr) return;
      try {
        for await (const chunk of proc.stderr) {
          log += decoder.decode(chunk, { stream: true });
          const match = log.match(/DevTools listening on (ws:\/\/[^\s]+)/);
          if (match) {
            clearTimeout(timer);
            resolveWs(match[1]);
            return;
          }
        }
      } catch {
        // Closed when the browser stops.
      }
    };
    void collect();
  });
  const port = new URL(wsUrl).port;
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json()) as {
    webSocketDebuggerUrl?: string;
  };
  if (!target.webSocketDebuggerUrl) throw new Error("DevTools did not create a page target");
  const page = await CdpPage.connect(target.webSocketDebuggerUrl);
  // As on a later start: neither the tour nor the setup lies over the canvas.
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: 'localStorage.setItem("slate.tour.v1", "1"); localStorage.setItem("slate.setup", "asked");',
  });
  await page.send("Page.bringToFront");
  const loaded = page.waitFor("Page.loadEventFired");
  await page.send("Page.navigate", { url });
  await loaded;
  return { proc, page };
}

export async function runPerfSmoke(options: { url?: string; budgets?: PerfBudgets } = {}): Promise<PerfSample> {
  const browser = findBrowser();
  if (!browser) throw new Error("No Chromium or Chrome found. Set CHROME_PATH to a browser binary.");
  const server = options.url ? null : await startServer();
  const profile = mkdtempSync(join(tmpdir(), "slate-perf-"));
  let proc: ReturnType<typeof Bun.spawn> | null = null;
  let page: CdpPage | null = null;
  try {
    const launched = await launchPage(browser, options.url ?? server!.url, profile);
    proc = launched.proc;
    page = launched.page;
    return await page.evaluate<PerfSample>(MEASURE_PAGE);
  } finally {
    page?.close();
    try {
      proc?.kill();
    } catch {
      // Already exited.
    }
    await proc?.exited.catch(() => {});
    await server?.stop();
    rmSync(profile, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const json = process.argv.includes("--json");
  const urlArg = process.argv.find((arg) => arg.startsWith("--url="));
  const url = urlArg?.slice("--url=".length);
  const browser = findBrowser();
  if (!browser) {
    console.log("performance smoke skipped: no Chromium or Chrome found (set CHROME_PATH)");
    process.exit(0);
  }
  try {
    let sample = await runPerfSmoke({ url });
    let failures = checkBudgets(sample, DEFAULT_BUDGETS);
    // A browser that just started misses a frame now and then. Something slow is slow twice.
    if (failures.length > 0) {
      sample = await runPerfSmoke({ url });
      failures = checkBudgets(sample, DEFAULT_BUDGETS);
    }
    if (json) {
      console.log(JSON.stringify({ sample, budgets: DEFAULT_BUDGETS, failures }, null, 2));
    } else {
      const fmt = (value: number): string => `${value.toFixed(1)} ms`;
      console.log(`performance smoke (${browser})`);
      console.log(`  load: ${fmt(sample.loadMs)} (budget <= ${DEFAULT_BUDGETS.loadMs} ms)`);
      console.log(
        `  drag frame: median ${fmt(sample.dragMedianMs)}, max ${fmt(sample.dragMaxMs)} (budget median <= ${DEFAULT_BUDGETS.dragMedianMs}, max <= ${DEFAULT_BUDGETS.dragMaxMs} ms)`,
      );
      console.log(
        `  panel switch: median ${fmt(sample.panelMedianMs)}, max ${fmt(sample.panelMaxMs)} (budget median <= ${DEFAULT_BUDGETS.panelMedianMs}, max <= ${DEFAULT_BUDGETS.panelMaxMs} ms)`,
      );
      if (failures.length > 0)
        console.log(`  exceeded: ${failures.map((failure) => `${failure.metric} ${fmt(failure.actual)} > ${failure.budget} ms`).join(", ")}`);
    }
    process.exit(failures.length > 0 ? 1 : 0);
  } catch (error) {
    console.error(`performance smoke failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
