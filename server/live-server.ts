// The Live tab's server half. GET /api/live/proxy?url=... serves a local dev
// server through the editor's own origin, so the editor can reach into the
// page's DOM and edit it in place; GET /api/live/bridge.js serves the script
// other origins load to join over postMessage.

import { join } from "node:path";
import { isLoopbackHostname } from "../src/shared/live-protocol.ts";
import { embeddedText } from "../workspace/assets.ts";
import { settleLivePage } from "./live-page.ts";

const PROXY_PATH = "/api/live/proxy";
const BRIDGE_PATH = "/api/live/bridge.js";

/** The URL a proxy request may fetch: http(s) on a loopback host, else null. */
export function proxyTarget(raw: string | null): URL | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!isLoopbackHostname(url.hostname)) return null;
  return url;
}

const CSP_META = /<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi;
const BASE_TAG = /<base[\s>][^>]*>/i;
const HEAD_TAG = /<head[^>]*>/i;

/** Page addresses for scripts inside a <script> element. */
const scriptString = (value: string): string => JSON.stringify(value).replace(/</g, "\\u003c");

const settleScript = (target: URL): string =>
  `<script>(${settleLivePage.toString()})(${[target.origin, `${target.pathname}${target.search}`, target.hash, PROXY_PATH].map(scriptString).join(",")})</script>`;

/** The address relative URLs of a page start from, which it may set itself. */
function baseOf(tag: string | undefined, target: URL): string {
  const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag ?? "");
  const own = href?.[1] ?? href?.[2] ?? href?.[3] ?? "";
  return URL.canParse(own, target.href) ? new URL(own, target).href : target.href;
}

/**
 * Makes proxied HTML behave like the original page: <base> points relative
 * URLs (scripts, styles, images) at the real origin, the address shows the
 * page's own path so that a client-side router finds its route, and the CSP
 * meta tag that would block the editor's own scripts is dropped.
 */
export function rewriteLiveHtml(html: string, target: URL): string {
  let out = html.replace(CSP_META, "");
  const base = `<base href="${escapeHtml(baseOf(BASE_TAG.exec(out)?.[0], target))}">${settleScript(target)}`;
  if (BASE_TAG.test(out)) {
    out = out.replace(BASE_TAG, () => base);
  } else if (HEAD_TAG.test(out)) {
    out = out.replace(HEAD_TAG, (match) => `${match}\n    ${base}`);
  } else {
    out = base + out;
  }
  return out;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function errorPage(target: URL, error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Live preview failed</title>
<style>body{font:14px/1.5 system-ui,sans-serif;margin:40px;color:#1b1b1a}code{background:#f0eee7;padding:2px 5px;border-radius:5px}h1{font-size:18px}</style>
</head><body data-slate-live-error="1"><h1>Could not open the live page</h1>
<p>The editor could not reach <code>${escapeHtml(target.href)}</code>.</p>
<p>${escapeHtml(detail)}</p>
<p>Start the project's dev server first, then open its URL again.</p></body></html>`;
}

/** Origin of the page opened last: its address is restored in the frame, so a reload asks the editor for it. */
let lastOrigin: string | null = null;

/** The live page a frame asks for by its own path, after a reload or a full page navigation. */
function framedTarget(request: Request, url: URL): URL | null {
  if (!lastOrigin || request.method !== "GET" || request.headers.get("sec-fetch-dest") !== "iframe") return null;
  return new URL(`${url.pathname}${url.search}`, lastOrigin);
}

/** What belongs to one connection, or tells the app that the editor is asking. */
const OWN_REQUEST_HEADERS = /^(?:host|connection|origin|referer|accept-encoding|content-length|upgrade-insecure-requests|sec-.*)$/;
/** What only holds for the connection to the app, or would keep the editor from showing and reading the page. */
const OWN_RESPONSE_HEADERS =
  /^(?:connection|keep-alive|transfer-encoding|content-encoding|content-length|content-security-policy.*|x-frame-options|cross-origin-.*|strict-transport-security|clear-site-data|location)$/;

function headersWithout(headers: Headers, left: RegExp): Headers {
  const kept = new Headers(headers);
  for (const name of [...headers.keys()]) if (left.test(name)) kept.delete(name);
  return kept;
}

let bridgeBundle: { js: string; at: number } | null = null;

async function bridgeScript(): Promise<string> {
  if (bridgeBundle && Date.now() - bridgeBundle.at < 500) return bridgeBundle.js;
  const embedded = await embeddedText("bridge.js");
  if (embedded !== null) {
    bridgeBundle = { js: embedded, at: Date.now() };
    return embedded;
  }
  const build = await Bun.build({
    entrypoints: [join(import.meta.dir, "../src/features/live/page/bridge-entry.ts")],
    target: "browser",
    format: "iife",
  });
  if (!build.success) throw new Error(build.logs.map((log) => String(log)).join("\n") || "bridge build failed");
  const js = await build.outputs[0].text();
  bridgeBundle = { js, at: Date.now() };
  return js;
}

/** Handles the live API paths; returns null when the path is not ours. */
export async function handleLiveRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);

  if (url.pathname === BRIDGE_PATH) {
    try {
      return new Response(await bridgeScript(), {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" },
      });
    } catch (error) {
      return new Response(`console.error(${JSON.stringify(String(error))});`, {
        headers: { "content-type": "application/javascript; charset=utf-8" },
      });
    }
  }

  const framed = url.pathname === PROXY_PATH ? null : framedTarget(request, url);
  if (url.pathname !== PROXY_PATH && !framed) return null;

  const target = framed ?? proxyTarget(url.searchParams.get("url"));
  if (!target) {
    return new Response("Only http(s) URLs on this machine can be proxied", { status: 400 });
  }

  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Only reading goes through the editor", { status: 405 });

  try {
    const upstream = await fetch(target, { method: request.method, redirect: "manual", headers: headersWithout(request.headers, OWN_REQUEST_HEADERS) });
    const headers = headersWithout(upstream.headers, OWN_RESPONSE_HEADERS);
    headers.set("cache-control", "no-store");
    const moved = upstream.status >= 300 && upstream.status < 400 ? upstream.headers.get("location") : null;
    if (moved) {
      const next = new URL(moved, target);
      if (!isLoopbackHostname(next.hostname)) throw new Error(`redirected off this machine to ${next.hostname}`);
      next.hash ||= target.hash;
      // The browser follows, so that it has the cookies of this answer by then.
      headers.set("location", `${PROXY_PATH}?url=${encodeURIComponent(next.href)}`);
      return new Response(null, { status: upstream.status, headers });
    }
    const type = upstream.headers.get("content-type") ?? "application/octet-stream";
    headers.set("content-type", type);
    if (!type.includes("text/html")) return new Response(upstream.body, { status: upstream.status, headers });
    lastOrigin = target.origin;
    headers.set("content-type", "text/html; charset=utf-8");
    return new Response(rewriteLiveHtml(await upstream.text(), target), { status: 200, headers });
  } catch (error) {
    return new Response(errorPage(target, error), {
      status: 502,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
}
