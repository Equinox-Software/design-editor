// Network sharing helpers shared by the dev server and the browser client:
// host/port flags, LAN URLs and choosing the address a share link should use.

import { isLoopbackHostname } from "./live-protocol.ts";

export interface ServerNetworkInfo {
  /** Address to open on this machine. */
  localUrl: string;
  /** Addresses other devices on the local network can open. */
  networkUrls: string[];
  shared: boolean;
}

export interface ServerOptions {
  hostname: string;
  /** Null when none was asked for; 0 asks for any free one. */
  port: number | null;
  help: boolean;
}

export function normalizeHost(raw: string): string {
  const value = raw.trim();
  if (value === "" || value === "true") return "0.0.0.0";
  return value;
}

export function isWildcardHost(hostname: string): boolean {
  const host = normalizeHost(hostname).toLowerCase();
  return host === "0.0.0.0" || host === "::" || host === "0" || host === "*";
}

export function isShareHostname(hostname: string): boolean {
  const host = normalizeHost(hostname).toLowerCase();
  return isWildcardHost(host) || !isLoopbackHostname(host);
}

function formatHost(hostname: string): string {
  const host = hostname.replace(/^\[|\]$/g, "");
  return host.includes(":") ? `[${host}]` : host;
}

/** Reads `--host [address]`, `--lan`, `--port <n>` and HOST/PORT env vars. */
export function parseServerOptions(args: readonly string[], env: Record<string, string | undefined>): ServerOptions {
  let hostname = env.HOST?.trim() ? normalizeHost(env.HOST) : "localhost";
  let portRaw = env.PORT?.trim();
  let help = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--lan") {
      hostname = "0.0.0.0";
    } else if (arg === "--host") {
      const next = args[index + 1];
      if (next !== undefined && !next.startsWith("-")) {
        hostname = normalizeHost(next);
        index += 1;
      } else {
        hostname = "0.0.0.0";
      }
    } else if (arg.startsWith("--host=")) {
      hostname = normalizeHost(arg.slice("--host=".length));
    } else if (arg === "--port") {
      const next = args[index + 1];
      if (next === undefined || next.startsWith("-")) throw new Error("--port needs a number");
      portRaw = next;
      index += 1;
    } else if (arg.startsWith("--port=")) {
      portRaw = arg.slice("--port=".length);
    }
  }
  let port: number | null = null;
  if (portRaw !== undefined && portRaw !== "") {
    const parsed = Number(portRaw);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) throw new Error(`invalid port "${portRaw}"`);
    port = parsed;
  }
  return { hostname, port, help };
}

/** URLs for the server at a hostname and port, given the machine's interface addresses. */
export function buildServerNetworkInfo(hostname: string, port: number, addresses: readonly string[] = []): ServerNetworkInfo {
  const host = normalizeHost(hostname);
  const wildcard = isWildcardHost(host);
  const loopback = !wildcard && isLoopbackHostname(host);
  const localHost = wildcard ? "localhost" : host;
  const localUrl = `http://${formatHost(localHost)}:${port}/`;
  const networkUrls: string[] = [];
  if (wildcard) {
    const seen = new Set<string>();
    for (const raw of addresses) {
      const address = raw.trim();
      if (!address || seen.has(address) || isLoopbackHostname(address)) continue;
      seen.add(address);
      networkUrls.push(`http://${formatHost(address)}:${port}/`);
    }
  } else if (!loopback) {
    networkUrls.push(localUrl);
  }
  return { localUrl, networkUrls, shared: networkUrls.length > 0 };
}

/** Prefers the first LAN address for share links opened on localhost. */
export function preferredShareUrl(href: string, info: ServerNetworkInfo | null): string {
  const url = new URL(href);
  if (!isLoopbackHostname(url.hostname) || !info || info.networkUrls.length === 0) return url.href;
  try {
    const target = new URL(info.networkUrls[0]);
    url.protocol = target.protocol;
    url.host = target.host;
  } catch {
    // Keep the current address when the reported URL is malformed.
  }
  return url.href;
}
