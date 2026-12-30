// Reads epics, stories and requirement pages from Jira and Confluence Cloud.
// Nothing is ever written there, and the token is never sent to the page.

import { AtlassianClient, AtlassianError, findSite, type Send, signInTo } from "../workspace/atlassian/client.ts";
import { describeSignIn, forgetSignIn, keepSignIn, readSignIn, signInFile } from "../workspace/atlassian/sign-in.ts";
import { readSources, SourceCache } from "../workspace/atlassian/sources.ts";
import { projectsRoot } from "../workspace/paths.ts";
import { readProject } from "../workspace/projects/projects.ts";
import { createRouter, onlyLocal } from "./router.ts";

interface AtlassianContext {
  address: string | null;
  root: string;
  /** Where the sign-in is kept. */
  file: string;
  send: Send;
  cache: SourceCache;
  wait?: (ms: number) => Promise<void>;
}

async function connectedClient({ file, send, wait }: AtlassianContext): Promise<AtlassianClient> {
  const signIn = await readSignIn(file);
  if (!signIn) throw new AtlassianError("signIn", "Jira and Confluence are not connected");
  return new AtlassianClient(signIn, send, wait);
}

const route = createRouter<AtlassianContext>(
  {
    // Whether it is connected, as whom and to what.
    "GET /api/atlassian": ({ file }) => describeSignIn(file),
    // Connects { site, email, token }.
    "PUT /api/atlassian": async ({ file, send, cache, wait, body }) => {
      const { site, email, token } = await body();
      await keepSignIn(file, await signInTo({ site: String(site ?? ""), email: String(email ?? ""), token: String(token ?? "") }, send, wait));
      cache.clear();
      return describeSignIn(file);
    },
    "DELETE /api/atlassian": async ({ file, cache }) => {
      await forgetSignIn(file);
      cache.clear();
      return describeSignIn(file);
    },

    // Whether there is a site at an address (?site=).
    "GET /api/atlassian/site": async ({ query, send, wait }) => ({ site: (await findSite(query.get("site") ?? "", send, wait)).site }),
    // Projects, issues and pages to track (?q=).
    "GET /api/atlassian/search": async ({ query, ...context }) => ({ results: await (await connectedClient(context)).search(query.get("q") ?? "") }),
    // What the sources of a project hold (?project=, &refs= more keys, &fresh=1 without the cache).
    "GET /api/atlassian/items": async ({ query, root, cache, ...context }) => {
      const client = await connectedClient({ root, cache, ...context });
      const { tracking } = await readProject(root, query.get("project") ?? "");
      const refs = (query.get("refs") ?? "").split(",").filter(Boolean);
      return readSources(client, cache, tracking, refs, query.get("fresh") === "1");
    },
  },
  {
    refuse: onlyLocal("Jira and Confluence can only be used"),
    // `trouble` tells the page what to offer.
    explain: (error) => (error instanceof AtlassianError ? { details: { trouble: error.trouble } } : null),
    headers: { "cache-control": "no-store" },
  },
);

const sharedCache = new SourceCache();

interface AtlassianOptions extends Pick<AtlassianContext, "address">, Partial<Omit<AtlassianContext, "address" | "send">> {
  request?: Send;
}

export const handleAtlassianRequest = (
  request: Request,
  { address, root = projectsRoot(), file = signInFile(), request: send = fetch, cache = sharedCache, wait }: AtlassianOptions,
): Promise<Response | null> => route(request, { address, root, file, send, cache, wait });
