// Some of the server can start programs or uses a person's own sign-ins. That
// part only answers requests from this machine that are addressed to it, so
// neither another computer nor a website behind a rebound name can reach it.

import { sameOrigin } from "./project-server.ts";
import { isLoopbackHostname } from "../src/shared/live-protocol.ts";

const LOOPBACK = /^(?:127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/;

/** `address` is where the request came from; null when unknown. */
export const isLocalRequest = (request: Request, address: string | null): boolean =>
  address !== null && LOOPBACK.test(address) && isLoopbackHostname(new URL(request.url).hostname) && sameOrigin(request);
