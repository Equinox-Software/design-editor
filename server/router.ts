// Answers requests from a table of routes: one line for each method and path.

import { errorMessage } from "../src/shared/text.ts";
import { type Body, isLocalRequest, jsonBody, sameOrigin } from "./requests.ts";

interface Call {
  request: Request;
  url: URL;
  query: URLSearchParams;
  /** What the `:words` of the route stand for. */
  params: Record<string, string>;
  body: () => Promise<Body>;
}

/** Answers with JSON, unless it makes the response itself. */
type Handler<Context> = (call: Call & Context) => unknown;

/** From "GET /api/projects/:project" to what answers it. The path is a regular expression apart from its `:words`; the method `*` stands for any other. */
export type Routes<Context> = Record<string, Handler<Context>>;

export interface RouterOptions<Context> {
  /** Paths that belong to these routes, even where no route has them. */
  owns?: RegExp;
  /** Why a request is not answered; null when it may be. */
  refuse: (request: Request, context: Context) => string | null;
  /** Tells more about some errors than their message and 400. */
  explain?: (error: unknown) => { status?: number; details: object } | null;
  headers?: Record<string, string>;
  isSlashAllowed?: boolean;
}

const notFound = (): Response => new Response("Not found", { status: 404 });

/** For routes that start programs or use somebody's sign-in. `what` begins the sentence that says no. */
export const onlyLocal =
  (what: string) =>
  (request: Request, { address }: { address: string | null }): string | null =>
    isLocalRequest(request, address) ? null : `${what} from the machine the editor runs on`;

export const onlyOwnWrites = (request: Request): string | null =>
  ["GET", "HEAD"].includes(request.method) || sameOrigin(request) ? null : "cross-origin writes are not allowed";

/** Makes the handler of an area of the server; it returns null for paths that are not its own. */
export function createRouter<Context extends object>(
  routes: Routes<Context>,
  { owns, refuse, explain, headers, isSlashAllowed = false }: RouterOptions<Context>,
): (request: Request, context: Context) => Promise<Response | null> {
  const table = Object.entries(routes).map(([route, handler]) => {
    const [method, path] = route.split(" ");
    return { method, handler, pattern: new RegExp(`^${path.replace(/:(\w+)/g, "(?<$1>[^/]+)")}${isSlashAllowed ? "/?" : ""}$`) };
  });

  return async (request, context) => {
    const url = new URL(request.url);
    const matching = table.flatMap(({ pattern, ...route }) => {
      const match = pattern.exec(url.pathname);
      return match ? [{ ...route, found: match.groups ?? {} }] : [];
    });
    if (matching.length === 0 && !owns?.test(url.pathname)) return null;
    const refusal = refuse(request, context);
    if (refusal !== null) return Response.json({ error: refusal }, { status: 403 });
    const route = matching.find(({ method }) => method === request.method || method === "*");
    if (!route) return notFound();
    try {
      const params = Object.fromEntries(Object.entries(route.found).map(([name, value]) => [name, decodeURIComponent(value)]));
      const answer = await route.handler({ ...context, request, url, query: url.searchParams, params, body: () => jsonBody(request) });
      return answer instanceof Response ? answer : Response.json(answer, { headers });
    } catch (error) {
      const { status = 400, details = {} } = explain?.(error) ?? {};
      return Response.json({ error: errorMessage(error), ...details }, { status });
    }
  };
}
