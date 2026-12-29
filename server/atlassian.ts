// Reads epics, stories and requirement pages from Jira and Confluence Cloud.
// Nothing is ever written there. The sign-in stays on this machine, in a file
// only its owner can read, and is never sent to the page.
//
//   GET    /api/atlassian               whether it is connected, and as whom
//   PUT    /api/atlassian               connect { site, email, token }
//   DELETE /api/atlassian               forget the sign-in
//   GET    /api/atlassian/items?project= what the sources of a project hold (&refs= more keys)

import { chmod, mkdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { isLocalRequest } from "./local-requests.ts";
import { jsonBody } from "./http.ts";
import { projectsRoot, readProject } from "../workspace/files.ts";
import { ISSUE_KEY, parseSource, readRequirements, type Source, type TrackedItem } from "../src/core/tracking.ts";

export interface SignIn {
  site: string;
  email: string;
  token: string;
}

export interface AtlassianOptions {
  address: string | null;
  root?: string;
  /** Where the sign-in is kept. */
  file?: string;
  request?: (url: string, init: RequestInit) => Promise<Response>;
}

const signInFile = (env: Record<string, string | undefined> = process.env): string =>
  env.SLATE_ATLASSIAN_FILE?.trim() || join(homedir(), ".config", "slate", "atlassian.json");

/** The host of a site, however it was typed; only Atlassian's own ever get the token. */
export function siteHost(text: string): string {
  const typed = text
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0];
  const host = /^[a-z0-9-]+$/.test(typed) ? `${typed}.atlassian.net` : typed;
  if (!/^[a-z0-9-]+\.atlassian\.net$/.test(host)) throw new Error("The site looks like your-company.atlassian.net");
  return host;
}

async function readSignIn(file: string): Promise<SignIn | null> {
  try {
    const { site, email, token } = (await Bun.file(file).json()) as Partial<SignIn>;
    return site && email && token ? { site: siteHost(site), email, token } : null;
  } catch {
    return null;
  }
}

type Json = Record<string, unknown>;

class Atlassian {
  constructor(
    private readonly signIn: SignIn,
    private readonly request: NonNullable<AtlassianOptions["request"]>,
  ) {}

  private async ask<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { site, email, token } = this.signIn;
    const response = await this.request(`https://${site}${path}`, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
      headers: {
        accept: "application/json",
        authorization: `Basic ${Buffer.from(`${email}:${token}`).toString("base64")}`,
        ...(init.body ? { "content-type": "application/json" } : {}),
      },
    });
    if (response.ok) return (await response.json()) as T;
    if (response.status === 401) throw new Error("Atlassian does not accept this e-mail address and token");
    if (response.status === 403 || response.status === 404) throw new Error("it does not exist or you may not see it");
    if (response.status === 429) throw new Error("Atlassian asks to wait a moment before trying again");
    const { errorMessages } = (await response.json().catch(() => ({}))) as { errorMessages?: string[] };
    throw new Error(errorMessages?.[0] ?? `Atlassian answered ${response.status}`);
  }

  async whoAmI(): Promise<string> {
    return String((await this.ask<Json>("/rest/api/3/myself")).displayName ?? "");
  }

  async issues(jql: string): Promise<TrackedItem[]> {
    const items: TrackedItem[] = [];
    let nextPageToken: string | undefined;
    do {
      const page = await this.ask<{ issues?: Json[]; nextPageToken?: string }>("/rest/api/3/search/jql", {
        method: "POST",
        body: JSON.stringify({ jql, fields: ["summary", "status", "issuetype", "parent"], maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) }),
      });
      for (const issue of page.issues ?? []) {
        const item = this.readIssue(issue);
        if (item) items.push(item);
      }
      nextPageToken = page.nextPageToken;
    } while (nextPageToken && items.length < MAX_ITEMS);
    return items;
  }

  private readIssue({ key, fields }: Json): TrackedItem | null {
    const { summary, status, issuetype, parent } = (fields ?? {}) as {
      summary?: string;
      status?: { name?: string; statusCategory?: { key?: string } };
      issuetype?: { name?: string; hierarchyLevel?: number };
      parent?: { key?: string };
    };
    const level = issuetype?.hierarchyLevel ?? 0;
    if (level < 0) return null;
    return {
      ref: String(key),
      kind: level > 0 ? "epic" : "story",
      type: issuetype?.name ?? "Issue",
      title: summary ?? "",
      status: status?.name ?? null,
      progress: PROGRESS[status?.statusCategory?.key ?? ""] ?? null,
      url: `https://${this.signIn.site}/browse/${key}`,
      parent: parent?.key ?? null,
    };
  }

  async page(id: string): Promise<TrackedItem[]> {
    const page = await this.ask<{ title?: string; body?: { storage?: { value?: string } } }>(`/wiki/api/v2/pages/${id}?body-format=storage`);
    const url = `https://${this.signIn.site}/wiki/pages/viewpage.action?pageId=${id}`;
    const ref = `page:${id}`;
    const requirement = ({ id: number, title }: { id: string; title: string }): TrackedItem => ({
      ref: `${ref}#${number}`,
      kind: "requirement",
      type: number === title ? "Section" : number,
      title,
      status: null,
      progress: null,
      url,
      parent: ref,
    });
    return [
      { ref, kind: "page", type: "Page", title: page.title ?? "", status: null, progress: null, url, parent: null },
      ...readRequirements(page.body?.storage?.value ?? "").map(requirement),
    ];
  }
}

const MAX_ITEMS = 1000;
const PROGRESS: Record<string, TrackedItem["progress"]> = { new: "new", indeterminate: "doing", done: "done" };

const queryOf = ({ kind, value }: Source): string =>
  kind === "issue"
    ? `key = "${value}" OR parent = "${value}" ORDER BY rank`
    : kind === "project"
      ? `project = "${value}" AND statusCategory != Done ORDER BY rank`
      : value;

export interface SourceResult {
  items: TrackedItem[];
  /** Sources that could not be read, with the reason. */
  failed: Array<{ source: string; reason: string }>;
}

async function readSources(atlassian: Atlassian, sources: string[], refs: string[]): Promise<SourceResult> {
  const items = new Map<string, TrackedItem>();
  const failed: SourceResult["failed"] = [];
  const results = await Promise.allSettled(
    sources.map(async (text) => {
      const source = parseSource(text);
      if (!source) throw new Error("this is no key, link or JQL query");
      return source.kind === "page" ? atlassian.page(source.value) : atlassian.issues(queryOf(source));
    }),
  );
  results.forEach((result, index) => {
    if (result.status === "fulfilled") for (const item of result.value) items.set(item.ref, items.get(item.ref) ?? item);
    else failed.push({ source: sources[index], reason: result.reason instanceof Error ? result.reason.message : String(result.reason) });
  });
  // What a design refers to may be done by now, or belong to another project.
  const others = refs.filter((ref) => ISSUE_KEY.test(ref) && !items.has(ref)).slice(0, 100);
  if (others.length > 0)
    for (const item of await atlassian.issues(`key in (${others.map((key) => `"${key}"`).join(", ")})`).catch(() => [])) items.set(item.ref, item);
  return { items: [...items.values()], failed };
}

export async function handleAtlassianRequest(
  request: Request,
  { address, root = projectsRoot(), file = signInFile(), request: send = fetch }: AtlassianOptions,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/atlassian" && url.pathname !== "/api/atlassian/items") return null;
  if (!isLocalRequest(request, address))
    return Response.json({ error: "Jira and Confluence can only be used from the machine the editor runs on" }, { status: 403 });

  try {
    if (url.pathname === "/api/atlassian") {
      if (request.method === "PUT") {
        const body = await jsonBody(request);
        const signIn = { site: siteHost(String(body.site ?? "")), email: String(body.email ?? "").trim(), token: String(body.token ?? "").trim() };
        if (!signIn.email || !signIn.token) throw new Error("The e-mail address and the token are both needed");
        await new Atlassian(signIn, send).whoAmI();
        await mkdir(dirname(file), { recursive: true });
        await Bun.write(file, JSON.stringify(signIn, null, 2), { mode: 0o600 });
        // The mode above only counts for a new file.
        await chmod(file, 0o600);
      }
      if (request.method === "DELETE") await rm(file, { force: true });
      const signIn = await readSignIn(file);
      return Response.json(signIn ? { connected: true, site: signIn.site, email: signIn.email } : { connected: false });
    }
    if (request.method !== "GET") return new Response("Not found", { status: 404 });
    const signIn = await readSignIn(file);
    if (!signIn) throw new Error("Jira and Confluence are not connected");
    const project = await readProject(root, url.searchParams.get("project") ?? "");
    return Response.json(await readSources(new Atlassian(signIn, send), project.tracking, (url.searchParams.get("refs") ?? "").split(",")));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
