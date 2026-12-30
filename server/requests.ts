// Who may ask the server for what, and reading what was sent.

import { isLoopbackHostname } from "../src/shared/live-protocol.ts";

export type Body = Record<string, unknown>;

export async function jsonBody(request: Request): Promise<Body> {
  try {
    const value = (await request.json()) as unknown;
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Body) : {};
  } catch {
    return {};
  }
}

/** Browsers send Origin on cross-site writes; only our own page may write. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // curl, tests, native clients
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

const LOOPBACK = /^(?:127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/;

/**
 * Some of the server can start programs or uses a person's own sign-ins. That
 * part only answers requests from this machine that are addressed to it, so
 * neither another computer nor a website behind a rebound name can reach it.
 * `address` is where the request came from; null when unknown.
 */
export const isLocalRequest = (request: Request, address: string | null): boolean =>
  address !== null && LOOPBACK.test(address) && isLoopbackHostname(new URL(request.url).hostname) && sameOrigin(request);
