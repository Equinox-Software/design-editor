// Where other devices reach the server.

import { isLoopbackHostname } from "../shared/live-protocol.ts";
import type { ServerNetworkInfo } from "../shared/network.ts";

let request: Promise<ServerNetworkInfo | null> | null = null;

/** The LAN addresses of a local server; null when the page itself is not opened on localhost. */
export function networkInfo(): Promise<ServerNetworkInfo | null> {
  if (!isLoopbackHostname(location.hostname)) return Promise.resolve(null);
  request ??= fetch("api/network", { headers: { accept: "application/json" } })
    .then(async (response) => (response.ok ? ((await response.json()) as ServerNetworkInfo) : null))
    .catch(() => null);
  return request;
}
