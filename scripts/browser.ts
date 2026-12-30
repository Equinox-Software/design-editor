// Drives an installed Chromium or Chrome over the DevTools protocol, for the speed check and the tests in a real browser.

import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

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

interface CdpReply {
  id: number;
  result?: Record<string, unknown>;
  error?: { message?: string };
}

const KEY_CODES: Record<string, number> = { Enter: 13, Escape: 27, Tab: 9, Delete: 46, Backspace: 8 };

export class BrowserPage {
  /** Errors nobody caught, in the order they happened. */
  readonly errors: string[] = [];
  /** Addresses the page asked for. */
  readonly requests: string[] = [];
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

  static async connect(wsUrl: string): Promise<BrowserPage> {
    const socket = new WebSocket(wsUrl);
    await new Promise<void>((resolveOpen, rejectOpen) => {
      socket.addEventListener("open", () => resolveOpen(), { once: true });
      socket.addEventListener("error", () => rejectOpen(new Error("Could not connect to DevTools")), { once: true });
    });
    return new BrowserPage(socket);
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

  async prepare({
    width = 1440,
    height = 900,
    isPhone = false,
    language = "en-US",
    scheme = "light",
    isStill = false,
    isOffline = false,
    storage = {},
  }: PageOptions): Promise<void> {
    this.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
      const { text, exception } = exceptionDetails as { text: string; exception?: { description?: string } };
      this.errors.push(exception?.description ?? text);
    });
    this.on("Network.requestWillBeSent", ({ request }) => void this.requests.push((request as { url: string }).url));
    await Promise.all(["Page.enable", "Runtime.enable", "Network.enable"].map((method) => this.send(method)));
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: isPhone });
    await this.send("Emulation.setTouchEmulationEnabled", { enabled: isPhone });
    await this.send("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: scheme },
        { name: "prefers-reduced-motion", value: isStill ? "reduce" : "no-preference" },
      ],
    });
    await this.send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 Chrome/140.0.0.0", acceptLanguage: language });
    if (isOffline) await this.send("Network.setBlockedURLs", { urls: ["https://*"] });
    const entries = JSON.stringify(Object.entries(storage));
    await this.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `if (!sessionStorage.visited) { sessionStorage.visited = "1"; for (const [key, value] of ${entries}) localStorage.setItem(key, value); }`,
    });
    await this.send("Page.bringToFront");
  }

  async goto(url: string): Promise<void> {
    const loaded = this.waitFor("Page.loadEventFired");
    await this.send("Page.navigate", { url });
    await loaded;
  }

  /** Waits until an expression of the page is true. */
  async until(expression: string, timeoutMs = 30_000): Promise<void> {
    const end = performance.now() + timeoutMs;
    while (!(await this.evaluate<boolean>(`Boolean(${expression})`))) {
      if (performance.now() > end) throw new Error(`Timed out waiting for ${expression}`);
      await Bun.sleep(25);
    }
  }

  /** Presses the mouse button at a point and lets go at the last one. */
  async drag(...points: Array<[x: number, y: number]>): Promise<void> {
    const mouse = (type: string, [x, y]: [number, number], buttons: number): Promise<unknown> =>
      this.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
    await mouse("mouseMoved", points[0], 0);
    await mouse("mousePressed", points[0], 1);
    for (const point of points.slice(1)) await mouse("mouseMoved", point, 1);
    await mouse("mouseReleased", points.at(-1)!, 0);
  }

  async doubleClick([x, y]: [x: number, y: number]): Promise<void> {
    for (const clickCount of [1, 2])
      for (const type of ["mousePressed", "mouseReleased"])
        await this.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount });
  }

  /** Clicks what lies at the middle of an element, as a person would. */
  async click(selector: string): Promise<void> {
    const quoted = JSON.stringify(selector);
    await this.until(`document.querySelector(${quoted})?.checkVisibility()`);
    const point = await this.evaluate<[number, number]>(`(() => {
      const element = document.querySelector(${quoted});
      element.scrollIntoView({ block: "nearest", behavior: "instant" });
      const { x, y, width, height } = element.getBoundingClientRect();
      const [left, top] = [x + width / 2, y + height / 2];
      const hit = document.elementFromPoint(left, top);
      if (!element.contains(hit)) throw new Error(${quoted} + " is covered by " + (hit?.outerHTML.slice(0, 120) ?? "nothing"));
      return [left, top];
    })()`);
    await this.drag(point);
  }

  async press(key: string, { ctrl = false, shift = false } = {}): Promise<void> {
    const text = key.length === 1 && !ctrl ? key : key === "Enter" ? "\r" : undefined;
    const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key;
    const windowsVirtualKeyCode = KEY_CODES[key] ?? key.toUpperCase().charCodeAt(0);
    const event = { key, code, windowsVirtualKeyCode, modifiers: (ctrl ? 2 : 0) + (shift ? 8 : 0) };
    await this.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...event, ...(text ? { text } : {}) });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  }

  async type(text: string): Promise<void> {
    await this.send("Input.insertText", { text });
  }

  on(method: string, listener: (params: Record<string, unknown>) => void): void {
    this.listeners.set(method, [...(this.listeners.get(method) ?? []), listener]);
  }

  close(): void {
    this.socket.close();
  }
}

export interface PageOptions {
  width?: number;
  height?: number;
  /** A phone: touch instead of a mouse, and its own viewport. */
  isPhone?: boolean;
  language?: string;
  scheme?: "light" | "dark";
  /** Only this computer can be reached. */
  isOffline?: boolean;
  /** Without animations. */
  isStill?: boolean;
  /** What the page finds in its storage on the first visit. */
  storage?: Record<string, string>;
}

export interface Browser {
  /** Opens an empty page with a storage of its own. */
  open(options?: PageOptions): Promise<BrowserPage>;
  close(): Promise<void>;
}

const ARGUMENTS = [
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
];

async function readDevToolsAddress(stream: ReadableStream<Uint8Array>): Promise<string> {
  let log = "";
  const decoder = new TextDecoder();
  for await (const chunk of stream) {
    log += decoder.decode(chunk, { stream: true });
    const match = /DevTools listening on (ws:\/\/\S+)/.exec(log);
    if (match) return match[1];
  }
  throw new Error(`The browser did not start\n${log}`);
}

export async function launchBrowser(binary: string): Promise<Browser> {
  const profile = mkdtempSync(join(tmpdir(), "slate-browser-"));
  const proc = Bun.spawn([binary, ...ARGUMENTS, `--user-data-dir=${profile}`, "about:blank"], {
    env: process.env,
    windowsHide: true,
    stdout: "ignore",
    stderr: "pipe",
  });
  const starting = setTimeout(() => proc.kill(), 60_000);
  const close = async (): Promise<void> => {
    proc.kill();
    await proc.exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 });
  };
  try {
    const address = await readDevToolsAddress(proc.stderr);
    clearTimeout(starting);
    const control = await BrowserPage.connect(address);
    return {
      open: async (options = {}) => {
        const { browserContextId } = await control.send("Target.createBrowserContext");
        const { targetId } = await control.send("Target.createTarget", { url: "about:blank", browserContextId });
        const page = await BrowserPage.connect(new URL(`/devtools/page/${String(targetId)}`, address).href);
        await page.prepare(options);
        return page;
      },
      close: async () => {
        control.close();
        await close();
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
