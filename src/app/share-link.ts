// Links that carry a whole design, compressed, in their address.

import { serializeDesign } from "../core/format/serialize.ts";
import type { DesignDoc } from "../core/model.ts";
import { isLoopbackHostname } from "../shared/live-protocol.ts";
import { preferredShareUrl, type ServerNetworkInfo } from "../shared/network.ts";
import { toast } from "./toast.ts";

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(encoded: string): Uint8Array<ArrayBuffer> {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

export const packDesign = async (text: string): Promise<string> => base64UrlEncode(await gzip(text));
export const unpackDesign = (packed: string): Promise<string> => gunzip(base64UrlDecode(packed));

/** The packed design in the address of the page, if it was opened through a link. */
export const linkedDesign = (hash: string): string | null => (hash.startsWith("#design=") ? hash.slice("#design=".length) : null);

let networkInfoRequest: Promise<ServerNetworkInfo | null> | null = null;

/** The local server's LAN addresses, when the page itself is opened on localhost. */
function loadNetworkInfo(): Promise<ServerNetworkInfo | null> {
  if (!isLoopbackHostname(location.hostname)) return Promise.resolve(null);
  networkInfoRequest ??= fetch("api/network", { headers: { accept: "application/json" } })
    .then(async (response) => (response.ok ? ((await response.json()) as ServerNetworkInfo) : null))
    .catch(() => null);
  return networkInfoRequest;
}

export async function shareLink(doc: DesignDoc, review = false): Promise<void> {
  const encoded = await packDesign(serializeDesign(doc));
  const info = await loadNetworkInfo();
  const share = new URL(preferredShareUrl(location.href, info));
  if (review) share.searchParams.set("view", "review");
  else share.searchParams.delete("view");
  share.hash = `design=${encoded}`;
  // Keep the address bar on the address this tab was opened from.
  const current = new URL(location.href);
  if (review) current.searchParams.set("view", "review");
  else current.searchParams.delete("view");
  current.hash = `design=${encoded}`;
  history.replaceState(null, "", `${current.pathname}${current.search}${current.hash}`);
  try {
    await navigator.clipboard.writeText(share.href);
    if (share.host !== location.host) toast(`${review ? "Review link" : "Link"} copied for your local network`, "success");
    else toast(review ? "Review link copied" : "Link copied", "success");
  } catch {
    toast("Link is in the address bar", "success");
  }
}

export async function shareOnLocalNetwork(doc: DesignDoc): Promise<void> {
  const encoded = await packDesign(serializeDesign(doc));
  const info = await loadNetworkInfo();
  if (isLoopbackHostname(location.hostname) && (!info || info.networkUrls.length === 0)) {
    toast("Network sharing is off - start Slate with --host (or HOST=0.0.0.0)", "warning");
    return;
  }
  const url = new URL(preferredShareUrl(location.href, info));
  url.searchParams.set("view", "review");
  url.hash = `design=${encoded}`;
  try {
    await navigator.clipboard.writeText(url.href);
    toast(`Network review link copied (${url.host})`, "success");
  } catch {
    toast("Could not copy the network link", "error");
  }
}
