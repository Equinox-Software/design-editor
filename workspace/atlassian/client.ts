// Speaks with Jira and Confluence Cloud, reading only. Every answer is checked
// for whether the sign-in still counted, because Jira treats an expired token
// like a stranger: it answers with an empty list instead of an error.

import { readRequirements, type TrackedItem } from "../../src/core/flow/tracking.ts";

export interface SignIn {
  site: string;
  email: string;
  token: string;
  /** Set for tokens with scopes, which only work through Atlassian's gateway. */
  cloudId?: string;
  name?: string;
  jira?: boolean;
  confluence?: boolean;
}

export type Send = (url: string, init: RequestInit) => Promise<Response>;

/** What is wrong decides what the person can do about it. */
export type Trouble = "site" | "signIn" | "missing" | "busy" | "offline" | "query";

export class AtlassianError extends Error {
  constructor(
    readonly trouble: Trouble,
    message: string,
  ) {
    super(message);
  }
}

export interface Found {
  /** What to track, as it is typed or kept in a project. */
  source: string;
  kind: "project" | "epic" | "story" | "page";
  title: string;
  detail: string;
}

/** The host of a site, however it was typed; only Atlassian's own ever get the token. */
export function siteHost(text: string): string {
  const typed = text
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0];
  const host = /^[a-z0-9-]+$/.test(typed) ? `${typed}.atlassian.net` : typed;
  if (!/^[a-z0-9-]+\.(?:atlassian\.net|jira\.com)$/.test(host))
    throw new AtlassianError("site", "Enter the address of your Atlassian Cloud site, such as your-company.atlassian.net");
  return host;
}

const TIMEOUT = 20_000;
const ATTEMPTS = 3;
const LONGEST_WAIT = 10_000;
const AT_ONCE = 6;
const MAX_ITEMS = 5000;
const BATCH = 500;
const FIELDS = ["summary", "status", "issuetype", "parent"];
const PROGRESS: Record<string, TrackedItem["progress"]> = { new: "new", indeterminate: "doing", done: "done" };

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs at most a few requests at the same time, the rest in the order they came. */
function createQueue(size: number): <T>(work: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: Array<() => void> = [];
  return async (work) => {
    if (running >= size) await new Promise<void>((resolve) => waiting.push(resolve));
    else running += 1;
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  };
}

function pauseBefore(attempt: number, response?: Response): number {
  const asked = Number(response?.headers.get("retry-after"));
  return Math.min(LONGEST_WAIT, asked > 0 ? asked * 1000 : 400 * 2 ** attempt);
}

async function sendPatiently(send: Send, url: string, init: RequestInit, wait: (ms: number) => Promise<void>): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const isLast = attempt === ATTEMPTS - 1;
    try {
      const response = await send(url, { ...init, redirect: "error", signal: AbortSignal.timeout(TIMEOUT) });
      if (isLast || ![429, 502, 503, 504].includes(response.status)) return response;
      await wait(pauseBefore(attempt, response));
    } catch {
      if (isLast) throw new AtlassianError("offline", "Atlassian cannot be reached. Check the connection to the internet");
      await wait(pauseBefore(attempt));
    }
  }
}

/** The id of a site, which also tells whether there is one at that address. */
export async function findSite(text: string, send: Send = fetch, wait = sleep): Promise<{ site: string; cloudId: string }> {
  const site = siteHost(text);
  const response = await sendPatiently(send, `https://${site}/_edge/tenant_info`, { headers: { accept: "application/json" } }, wait);
  const { cloudId } = (response.ok ? await response.json().catch(() => ({})) : {}) as { cloudId?: string };
  if (!cloudId) throw new AtlassianError("site", `There is no Atlassian site at ${site}`);
  return { site, cloudId };
}

type Json = Record<string, unknown>;

const ISSUE_KEY = /^[a-z][a-z0-9_]+-\d+$/i;

const asFound = ({ ref, kind, type, title, status }: TrackedItem): Found => ({
  source: ref,
  kind: kind === "epic" ? "epic" : "story",
  title,
  detail: [ref, type, status].filter(Boolean).join(" · "),
});

export class AtlassianClient {
  private readonly queued = createQueue(AT_ONCE);

  constructor(
    readonly signIn: SignIn,
    private readonly send: Send = fetch,
    private readonly wait = sleep,
  ) {}

  private address(path: string): string {
    const { site, cloudId } = this.signIn;
    if (!cloudId) return `https://${site}${path}`;
    return `https://api.atlassian.com/ex/${path.startsWith("/wiki/") ? "confluence" : "jira"}/${cloudId}${path}`;
  }

  private request(path: string, body?: unknown): Promise<Response> {
    const { email, token } = this.signIn;
    const headers = {
      accept: "application/json",
      authorization: `Basic ${Buffer.from(`${email}:${token}`).toString("base64")}`,
      ...(body ? { "content-type": "application/json" } : {}),
    };
    const init = body ? { method: "POST", headers, body: JSON.stringify(body) } : { headers };
    return this.queued(() => sendPatiently(this.send, this.address(path), init, this.wait));
  }

  private async ask<T>(path: string, body?: unknown): Promise<T> {
    const response = await this.request(path, body);
    const isStranger = response.status === 401 || /FAILED|DENIED/.test(response.headers.get("x-seraph-loginreason") ?? "");
    // Confluence hides from strangers that a page exists.
    if (isStranger || ([403, 404].includes(response.status) && !(await this.isSignedIn())))
      throw new AtlassianError("signIn", "Atlassian does not accept the token any more. It may have expired");
    if (response.ok) return (await response.json()) as T;
    if (response.status === 403 || response.status === 404) throw new AtlassianError("missing", "it does not exist or you may not see it");
    if (response.status === 429) throw new AtlassianError("busy", "Atlassian asks to wait a moment before trying again");
    const { errorMessages } = (await response.json().catch(() => ({}))) as { errorMessages?: string[] };
    if (response.status === 400) throw new AtlassianError("query", errorMessages?.[0] ?? "Jira does not understand this query");
    throw new AtlassianError("offline", errorMessages?.[0] ?? `Atlassian answered ${response.status}`);
  }

  private async isSignedIn(): Promise<boolean> {
    const { jira, confluence } = await this.reach();
    return jira || confluence;
  }

  /** Which of the two the sign-in opens, and whose it is. */
  async reach(): Promise<{ name: string; jira: boolean; confluence: boolean }> {
    const [person, spaces] = await Promise.all([this.request("/rest/api/3/myself"), this.request("/wiki/api/v2/spaces?limit=1")]);
    const busy = [person, spaces].find(({ status }) => status === 429 || status >= 500);
    if (busy && !person.ok && !spaces.ok) throw new AtlassianError("busy", `Atlassian answered ${busy.status}. Try again in a moment`);
    const { displayName } = (person.ok ? await person.json() : {}) as { displayName?: string };
    return { name: displayName ?? "", jira: person.ok, confluence: spaces.ok };
  }

  /** What is wrong with a query. A search itself answers a wrong one with an empty list. */
  private async problemsOf(jql: string): Promise<string[]> {
    try {
      const { queries } = await this.ask<{ queries?: Array<{ errors?: string[] }> }>("/rest/api/3/jql/parse?validation=strict", { queries: [jql] });
      return queries?.[0]?.errors ?? [];
    } catch (error) {
      if (error instanceof AtlassianError && error.trouble === "signIn") throw error;
      // A token with scopes may be allowed to search but not to check.
      return [];
    }
  }

  private async idsOf(jql: string): Promise<{ ids: string[]; isCut: boolean }> {
    const ids: string[] = [];
    let nextPageToken: string | undefined;
    do {
      const page = await this.ask<{ issues?: Array<{ id: string }>; nextPageToken?: string }>("/rest/api/3/search/jql", {
        jql,
        fields: ["id"],
        maxResults: MAX_ITEMS,
        ...(nextPageToken ? { nextPageToken } : {}),
      });
      ids.push(...(page.issues ?? []).map(({ id }) => id));
      nextPageToken = page.nextPageToken === nextPageToken ? undefined : page.nextPageToken;
    } while (nextPageToken && ids.length < MAX_ITEMS);
    return { ids: ids.slice(0, MAX_ITEMS), isCut: nextPageToken !== undefined || ids.length > MAX_ITEMS };
  }

  /** The issues of a query in its order. Ids come thousands at a time, and their details in parallel. */
  async issues(jql: string): Promise<{ items: TrackedItem[]; isCut: boolean }> {
    const [problems, { ids, isCut }] = await Promise.all([this.problemsOf(jql), this.idsOf(jql)]);
    if (problems.length > 0) throw new AtlassianError("query", problems[0]);
    return { items: await this.byKey(ids), isCut };
  }

  /** In the order of the board, which only sites with Jira Software know. */
  async ranked(jql: string): Promise<{ items: TrackedItem[]; isCut: boolean }> {
    try {
      return await this.issues(`${jql} ORDER BY rank`);
    } catch (error) {
      if (error instanceof AtlassianError && error.trouble === "query" && /\brank\b/i.test(error.message)) return this.issues(`${jql} ORDER BY key`);
      throw error;
    }
  }

  /** Issues by keys or ids, in that order. Unlike a query it is not refused as a whole because one of them is gone. */
  async byKey(keys: readonly string[]): Promise<TrackedItem[]> {
    const batches = Array.from({ length: Math.ceil(keys.length / BATCH) }, (_, index) => keys.slice(index * BATCH, (index + 1) * BATCH));
    const answers = await Promise.all(
      batches.map((issueIdsOrKeys) => this.ask<{ issues?: Json[] }>("/rest/api/3/issue/bulkfetch", { issueIdsOrKeys, fields: FIELDS })),
    );
    const found = new Map(
      answers.flatMap(({ issues = [] }) => issues.flatMap((issue) => [[String(issue.id), issue] as const, [String(issue.key), issue] as const])),
    );
    return keys.flatMap((key) => {
      const issue = found.get(key);
      return (issue && this.readIssue(issue)) ?? [];
    });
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
      url: `https://${this.signIn.site}/browse/${String(key)}`,
      parent: parent?.key ?? null,
    };
  }

  async page(id: string): Promise<TrackedItem[]> {
    const page = await this.ask<{ title?: string; body?: { storage?: { value?: string } } }>(`/wiki/api/v2/pages/${id}?body-format=storage`);
    const ref = `page:${id}`;
    const base = { status: null, progress: null, url: `https://${this.signIn.site}/wiki/pages/viewpage.action?pageId=${id}` };
    return [
      { ...base, ref, kind: "page", type: "Page", title: page.title ?? "", parent: null },
      ...readRequirements(page.body?.storage?.value ?? "").map(({ id: number, title }): TrackedItem => ({
        ...base,
        ref: `${ref}#${number}`,
        kind: "requirement",
        type: number === title ? "Section" : number,
        title,
        parent: ref,
      })),
    ];
  }

  /** Projects, issues and pages whose name has the words of a search. */
  async search(text: string): Promise<Found[]> {
    const { jira = true, confluence = true } = this.signIn;
    const words = text
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
      .slice(0, 100);
    if (words.length < 2) return [];
    const parts = await Promise.allSettled([
      jira ? this.findKey(text.trim()) : [],
      jira ? this.findProjects(text.trim()) : [],
      jira ? this.findIssues(words) : [],
      confluence ? this.findPages(words) : [],
    ]);
    const failed = parts.filter((part) => part.status === "rejected");
    const signedOut = failed.find(({ reason }) => reason instanceof AtlassianError && reason.trouble === "signIn");
    if (signedOut ?? failed.length === parts.length) throw (signedOut ?? failed[0]).reason;
    const found = parts.flatMap((part) => (part.status === "fulfilled" ? part.value : []));
    return [...new Map(found.map((entry) => [entry.source, entry])).values()];
  }

  private async findProjects(text: string): Promise<Found[]> {
    const { values = [] } = await this.ask<{ values?: Array<{ key: string; name: string }> }>(
      `/rest/api/3/project/search?maxResults=4&orderBy=key&query=${encodeURIComponent(text)}`,
    );
    return values.map(({ key, name }) => ({ source: key, kind: "project", title: name, detail: key }));
  }

  private async findKey(text: string): Promise<Found[]> {
    return ISSUE_KEY.test(text) ? (await this.byKey([text.toUpperCase()])).map(asFound) : [];
  }

  private async findIssues(words: string): Promise<Found[]> {
    const { issues = [] } = await this.ask<{ issues?: Json[] }>("/rest/api/3/search/jql", {
      jql: `summary ~ "${words}*" ORDER BY updated DESC`,
      fields: FIELDS,
      maxResults: 20,
    });
    return issues
      .flatMap((issue) => this.readIssue(issue) ?? [])
      .sort((a, b) => Number(b.kind === "epic") - Number(a.kind === "epic"))
      .slice(0, 8)
      .map(asFound);
  }

  private async findPages(words: string): Promise<Found[]> {
    const cql = encodeURIComponent(`type = page AND title ~ "${words}*"`);
    const { results = [] } = await this.ask<{
      results?: Array<{ content?: { id?: string; title?: string }; resultGlobalContainer?: { title?: string } }>;
    }>(`/wiki/rest/api/search?limit=5&cql=${cql}`);
    return results.flatMap(({ content, resultGlobalContainer }) =>
      content?.id ? [{ source: `page:${content.id}`, kind: "page" as const, title: content.title ?? "", detail: resultGlobalContainer?.title ?? "" }] : [],
    );
  }
}

/** Tries a sign-in the way each kind of token needs it. */
export async function signInTo(input: { site: string; email: string; token: string }, send: Send = fetch, wait = sleep): Promise<SignIn> {
  const email = input.email.trim();
  const token = input.token.trim();
  if (!email || !token) throw new AtlassianError("signIn", "The email address and the token are both needed");
  const { site, cloudId } = await findSite(input.site, send, wait);
  for (const way of [
    { site, email, token },
    { site, email, token, cloudId },
  ]) {
    const { name, jira, confluence } = await new AtlassianClient(way, send, wait).reach();
    if (jira || confluence) return { ...way, name, jira, confluence };
  }
  throw new AtlassianError("signIn", "Atlassian does not accept this email address and token");
}
