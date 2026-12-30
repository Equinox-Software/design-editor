import { describe, expect, test } from "bun:test";
import { Window } from "../window.ts";
import { LIVE_CHANNEL, isLiveCommand, isLiveEvent, isLoopbackHostname, overridesToCss, type LiveOverride } from "../../src/shared/live-protocol.ts";
import { installLiveBridge, isAllowedBridgeParent } from "../../src/features/live/page/bridge.ts";
import { selectorFor } from "../../src/features/live/page/selector.ts";
import { toHexColor } from "../../src/features/live/live-styles.ts";
import { normalizeLiveUrl } from "../../src/features/live/live-url.ts";
import { handleLiveRequest, proxyTarget, rewriteLiveHtml } from "../../server/live-server.ts";

function setupWindow(html: string): Window {
  const window = new Window({ url: "http://localhost:5173/" });
  window.document.body.innerHTML = html;
  return window;
}

describe("live URL handling", () => {
  test("accepts bare host:port and full URLs", () => {
    expect(normalizeLiveUrl("localhost:5173")).toBe("http://localhost:5173/");
    expect(normalizeLiveUrl("  http://localhost:5173/app?x=1 ")).toBe("http://localhost:5173/app?x=1");
    expect(normalizeLiveUrl("https://example.com")).toBe("https://example.com/");
  });

  test("rejects empty and non-web URLs", () => {
    expect(normalizeLiveUrl("")).toBeNull();
    expect(normalizeLiveUrl("   ")).toBeNull();
    expect(normalizeLiveUrl("ftp://localhost:21")).toBeNull();
  });

  test("knows loopback hosts", () => {
    expect(isLoopbackHostname("localhost")).toBe(true);
    expect(isLoopbackHostname("shop.localhost")).toBe(true);
    expect(isLoopbackHostname("127.0.0.1")).toBe(true);
    expect(isLoopbackHostname("[::1]")).toBe(true);
    expect(isLoopbackHostname("example.com")).toBe(false);
  });

  test("converts computed colors for the color input", () => {
    expect(toHexColor("rgb(255, 128, 0)")).toBe("#ff8000");
    expect(toHexColor("rgba(0, 0, 0, 0.5)")).toBe("#000000");
    expect(toHexColor("#ABC")).toBe("#aabbcc");
    expect(toHexColor("#112233")).toBe("#112233");
    expect(toHexColor("transparent")).toBeNull();
    expect(toHexColor("")).toBeNull();
  });
});

describe("live protocol", () => {
  test("recognizes commands and events by channel and type", () => {
    expect(isLiveCommand({ channel: LIVE_CHANNEL, type: "pick", enabled: true })).toBe(true);
    expect(isLiveCommand({ channel: LIVE_CHANNEL, type: "dots", enabled: true })).toBe(true);
    expect(isLiveCommand({ channel: LIVE_CHANNEL, type: "nope" })).toBe(false);
    expect(isLiveCommand({ channel: "other", type: "pick" })).toBe(false);
    expect(isLiveEvent({ channel: LIVE_CHANNEL, type: "ready" })).toBe(true);
    expect(isLiveEvent({ channel: LIVE_CHANNEL, type: "overrides", overrides: [] })).toBe(true);
    expect(isLiveEvent(null)).toBe(false);
  });

  test("exports the overrides as grouped CSS", () => {
    const overrides: LiveOverride[] = [
      { selector: "#hero > h1.title", prop: "color", value: "#ff0000" },
      { selector: "#hero > h1.title", prop: "font-size", value: "32px" },
      { selector: "body > button", prop: "background-color", value: "#00ff00" },
    ];
    expect(overridesToCss(overrides)).toBe(
      "#hero > h1.title {\n  color: #ff0000 !important;\n  font-size: 32px !important;\n}\n\nbody > button {\n  background-color: #00ff00 !important;\n}\n",
    );
    expect(overridesToCss([])).toBe("");
  });

  test("bridge parents are gated by origin", () => {
    expect(isAllowedBridgeParent("http://localhost:4477")).toBe(true);
    expect(isAllowedBridgeParent("http://127.0.0.1:3000")).toBe(true);
    expect(isAllowedBridgeParent("http://evil.test")).toBe(false);
    expect(isAllowedBridgeParent("null")).toBe(false);
    expect(isAllowedBridgeParent("http://evil.test", "http://evil.test")).toBe(true);
    expect(isAllowedBridgeParent("http://localhost:4477", "http://localhost:9999")).toBe(false);
  });
});

describe("live bridge", () => {
  test("builds selectors from ids, classes and sibling positions", () => {
    const window = setupWindow(`<div id="hero"><h1 class="title">Hello</h1></div><ul class="list"><li>a</li><li>b</li></ul>`);
    const document = window.document;
    expect(selectorFor(document.querySelector("h1")!)).toBe("#hero > h1.title");
    expect(selectorFor(document.querySelectorAll("li")[1])).toBe("body > ul.list > li:nth-of-type(2)");
  });

  test("picks elements and applies live overrides", () => {
    const window = setupWindow(`<div id="hero"><h1 class="title">Hello</h1></div>`);
    const picks: Array<{ tag: string; selector: string }> = [];
    const overrideLists: LiveOverride[][] = [];
    const bridge = installLiveBridge(window, {
      handlers: {
        onSelect: (info) => {
          if (info) picks.push({ tag: info.tag, selector: info.selector });
        },
        onOverrides: (list) => overrideLists.push(list),
      },
    });
    const heading = window.document.querySelector("h1")!;
    bridge.pick(true);
    heading.click();
    expect(picks.at(-1)).toEqual({ tag: "h1", selector: "#hero > h1.title" });

    bridge.applyStyle("color", "rgb(255, 0, 0)");
    const styled = heading as unknown as HTMLElement;
    expect(styled.style.getPropertyValue("color")).toBe("rgb(255, 0, 0)");
    expect(styled.style.getPropertyPriority("color")).toBe("important");
    expect(overrideLists.at(-1)).toEqual([{ selector: "#hero > h1.title", prop: "color", value: "rgb(255, 0, 0)" }]);

    bridge.clearStyle("color", "#hero > h1.title");
    expect(styled.style.getPropertyValue("color")).toBe("");
    expect(overrideLists.at(-1)).toEqual([]);
  });

  test("clicks are only swallowed while picking", () => {
    const window = setupWindow(`<button id="go">Go</button>`);
    const bridge = installLiveBridge(window, {});
    const button = window.document.querySelector("button")!;
    bridge.pick(true);
    expect(button.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }))).toBe(false);
    bridge.pick(false);
    expect(button.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }))).toBe(true);
  });

  test("interaction dots mark presses, holds and keys in the page", () => {
    const window = setupWindow(`<button id="go">Go</button>`);
    const bridge = installLiveBridge(window, {});
    bridge.dots(true);
    const document = window.document;
    expect(document.querySelector(".slate-interaction-layer")).toBeTruthy();
    document.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, clientX: 12, clientY: 18, button: 0 }));
    expect(document.querySelectorAll(".slate-press")).toHaveLength(1);
    document.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 12, clientY: 18 }));
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "a", code: "KeyA", bubbles: true }));
    expect(document.querySelectorAll(".slate-key")).toHaveLength(1);
    document.dispatchEvent(new window.KeyboardEvent("keyup", { key: "a", code: "KeyA", bubbles: true }));
    bridge.dots(false);
    expect(document.querySelectorAll(".slate-press, .slate-key")).toHaveLength(0);
  });

  test("reset restores the original inline styles", () => {
    const window = setupWindow(`<p id="note" style="color: blue">hi</p>`);
    const bridge = installLiveBridge(window, {});
    const note = window.document.querySelector("p") as unknown as HTMLElement;
    bridge.pick(true);
    note.click();
    bridge.applyStyle("color", "red");
    bridge.applyStyle("padding", "8px");
    expect(note.style.getPropertyValue("color")).toBe("red");
    expect(note.style.getPropertyValue("padding")).toBe("8px");

    bridge.reset();
    expect(note.style.getPropertyValue("color")).toBe("blue");
    expect(note.style.getPropertyValue("padding")).toBe("");
    expect(bridge.overrides()).toEqual([]);
  });

  test("installing twice returns the same bridge", () => {
    const window = setupWindow(`<div>x</div>`);
    const first = installLiveBridge(window, {});
    const second = installLiveBridge(window, {});
    expect(second).toBe(first);
  });

  test("the served bridge forwards events to the parent", async () => {
    const parent = new Window({ url: "http://localhost:4477/" });
    const child = new Window({ url: "http://localhost:5173/" });
    Object.defineProperty(child, "parent", { value: parent, configurable: true });
    child.document.body.innerHTML = `<h1 id="title">Hi</h1>`;
    const events: Array<{ type?: string; info?: { selector?: string } }> = [];
    parent.addEventListener("message", (event) => events.push(event.data as { type?: string }));
    installLiveBridge(child, { parent: true }).pick(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(events.map((event) => event.type)).toContain("ready");

    child.document.querySelector("h1")!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const selected = events.find((event) => event.type === "selected");
    expect(selected?.info?.selector).toBe("#title");
  });
});

describe("live proxy", () => {
  test("only loopback http(s) URLs are proxied", () => {
    expect(proxyTarget("http://localhost:5173/")?.href).toBe("http://localhost:5173/");
    expect(proxyTarget("http://127.0.0.1:8080/app")?.port).toBe("8080");
    expect(proxyTarget("https://[::1]:8443/")).not.toBeNull();
    expect(proxyTarget("http://example.com/")).toBeNull();
    expect(proxyTarget("ftp://localhost/")).toBeNull();
    expect(proxyTarget(null)).toBeNull();
  });

  test("proxied html keeps the target origin for its assets", () => {
    const html = rewriteLiveHtml(
      `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="frame-ancestors 'none'"><title>x</title></head><body><script src="/app.js"></script></body></html>`,
      new URL("http://localhost:5173/shop/"),
    );
    expect(html).toContain('<base href="http://localhost:5173/shop/">');
    expect(html).not.toContain("Content-Security-Policy");
    expect(html).toContain('<script src="/app.js">');
  });

  test("the base of a page is kept at its own address and headless html still gets one", () => {
    expect(rewriteLiveHtml(`<base href="/old/"><p>x</p>`, new URL("http://localhost:5173/shop/"))).toContain('<base href="http://localhost:5173/old/">');
    expect(rewriteLiveHtml(`<p>x</p>`, new URL("http://localhost:5173/")).startsWith('<base href="http://localhost:5173/">')).toBe(true);
  });

  test("a local page is served through the editor with its CSP dropped", async () => {
    const server = Bun.serve({
      port: 0,
      fetch: () =>
        new Response(`<html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'"></head><body>hello</body></html>`, {
          headers: { "content-type": "text/html", "x-frame-options": "DENY" },
        }),
    });
    try {
      const target = `http://127.0.0.1:${server.port}/`;
      const response = await handleLiveRequest(new Request(`http://localhost:4477/api/live/proxy?url=${encodeURIComponent(target)}`));
      expect(response?.status).toBe(200);
      const html = await response!.text();
      expect(html).toContain(`<base href="${target}">`);
      expect(html).not.toContain("Content-Security-Policy");
      expect(html).toContain("hello");
    } finally {
      await server.stop(true);
    }
  });

  test("a redirect is passed on with its cookie, but not to another machine", async () => {
    const server = Bun.serve({
      port: 0,
      fetch: (request) =>
        new Response(null, {
          status: 302,
          headers: { location: new URL(request.url).pathname === "/out" ? "http://example.com/" : "/next", "set-cookie": "session=1; Path=/" },
        }),
    });
    const ask = (path: string, init?: RequestInit): Promise<Response | null> =>
      handleLiveRequest(new Request(`http://localhost:4477/api/live/proxy?url=${encodeURIComponent(`http://127.0.0.1:${server.port}${path}`)}`, init));
    try {
      const moved = await ask("/enter#part");
      expect(moved?.status).toBe(302);
      expect(moved?.headers.get("set-cookie")).toContain("session=1");
      expect(moved?.headers.get("location")).toBe(`/api/live/proxy?url=${encodeURIComponent(`http://127.0.0.1:${server.port}/next#part`)}`);
      expect((await ask("/out"))?.status).toBe(502);
      expect((await ask("/enter", { method: "POST" }))?.status).toBe(405);
    } finally {
      await server.stop(true);
    }
  });

  test("external URLs are refused", async () => {
    const response = await handleLiveRequest(new Request("http://localhost:4477/api/live/proxy?url=http%3A%2F%2Fexample.com%2F"));
    expect(response?.status).toBe(400);
  });

  test("the bridge script is served as a classic script", async () => {
    const response = await handleLiveRequest(new Request("http://localhost:4477/api/live/bridge.js"));
    expect(response?.headers.get("content-type")).toContain("javascript");
    const js = await response!.text();
    expect(js).toContain(LIVE_CHANNEL);
    expect(js).not.toMatch(/^\s*import\s/m);
  });
});
