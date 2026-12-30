// Reads epics, stories and requirement pages from Jira and Confluence Cloud.
// Nothing is ever written there, and the token is never sent to the page.
//
//   GET    /api/atlassian                 whether it is connected, as whom and to what
//   PUT    /api/atlassian                 connect { site, email, token }
//   DELETE /api/atlassian                 forget the sign-in
//   GET    /api/atlassian/site?site=      whether there is a site at an address
//   GET    /api/atlassian/search?q=       projects, issues and pages to track
//   GET    /api/atlassian/items?project=  what the sources of a project hold (&refs= more keys, &fresh=1 without the cache)
//
// Errors come with `trouble`, which tells the page what to offer.

import { AtlassianClient, AtlassianError, findSite, type Send, signInTo } from "../workspace/atlassian-client.ts";
import { forgetSignIn, keepSignIn, readSignIn, readSources, signInFile, SourceCache } from "../workspace/atlassian.ts";
import { projectsRoot, readProject } from "../workspace/files.ts";
import { jsonBody } from "./http.ts";
import { isLocalRequest } from "./local-requests.ts";

export interface AtlassianOptions {
  address: string | null;
  root?: string;
  /** Where the sign-in is kept. */
  file?: string;
  request?: Send;
  cache?: SourceCache;
  wait?: (ms: number) => Promise<void>;
}

const sharedCache = new SourceCache();

async function describe(file: string): Promise<object> {
  const signIn = await readSignIn(file);
  if (!signIn) return { connected: false };
  const { site, email, name = "", jira = true, confluence = true } = signIn;
  return { connected: true, site, email, name, jira, confluence };
}

export async function handleAtlassianRequest(
  request: Request,
  { address, root = projectsRoot(), file = signInFile(), request: send = fetch, cache = sharedCache, wait }: AtlassianOptions,
): Promise<Response | null> {
  const url = new URL(request.url);
  const action = /^\/api\/atlassian(?:\/(site|search|items))?$/.exec(url.pathname);
  if (!action) return null;
  if (!isLocalRequest(request, address))
    return Response.json({ error: "Jira and Confluence can only be used from the machine the editor runs on" }, { status: 403 });

  const answer = async (): Promise<object | null> => {
    if (!action[1]) {
      if (request.method === "PUT") {
        const { site, email, token } = await jsonBody(request);
        await keepSignIn(file, await signInTo({ site: String(site ?? ""), email: String(email ?? ""), token: String(token ?? "") }, send, wait));
        cache.clear();
      } else if (request.method === "DELETE") {
        await forgetSignIn(file);
        cache.clear();
      } else if (request.method !== "GET") return null;
      return describe(file);
    }
    if (request.method !== "GET") return null;
    if (action[1] === "site") return { site: (await findSite(url.searchParams.get("site") ?? "", send, wait)).site };
    const signIn = await readSignIn(file);
    if (!signIn) throw new AtlassianError("signIn", "Jira and Confluence are not connected");
    const client = new AtlassianClient(signIn, send, wait);
    if (action[1] === "search") return { results: await client.search(url.searchParams.get("q") ?? "") };
    const project = await readProject(root, url.searchParams.get("project") ?? "");
    const refs = (url.searchParams.get("refs") ?? "").split(",").filter(Boolean);
    return readSources(client, cache, project.tracking, refs, url.searchParams.get("fresh") === "1");
  };

  try {
    const body = await answer();
    return body ? Response.json(body, { headers: { "cache-control": "no-store" } }) : new Response("Not found", { status: 404 });
  } catch (error) {
    const trouble = error instanceof AtlassianError ? error.trouble : undefined;
    return Response.json({ error: error instanceof Error ? error.message : String(error), trouble }, { status: 400 });
  }
}
