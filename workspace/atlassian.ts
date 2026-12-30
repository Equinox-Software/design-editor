// What the sources of a project hold in Jira and Confluence, and the sign-in
// for it. The sign-in stays on this machine, in a file only its owner can read.

import { chmod, mkdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { ISSUE_KEY, parseSource, type Source, type TrackedItem } from "../src/core/flow/tracking.ts";
import { type AtlassianClient, AtlassianError, siteHost, type SignIn } from "./atlassian-client.ts";

export const signInFile = (env: Record<string, string | undefined> = process.env): string =>
  env.SLATE_ATLASSIAN_FILE?.trim() || join(homedir(), ".config", "slate", "atlassian.json");

export async function readSignIn(file: string): Promise<SignIn | null> {
  try {
    const kept = (await Bun.file(file).json()) as Partial<SignIn>;
    return kept.site && kept.email && kept.token ? { ...(kept as SignIn), site: siteHost(kept.site) } : null;
  } catch {
    return null;
  }
}

export async function keepSignIn(file: string, signIn: SignIn): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await Bun.write(file, JSON.stringify(signIn, null, 2), { mode: 0o600 });
  // The mode above only counts for a new file.
  await chmod(file, 0o600);
}

export const forgetSignIn = (file: string): Promise<void> => rm(file, { force: true });

interface Part {
  items: TrackedItem[];
  isCut: boolean;
}

export interface SourceResult {
  items: TrackedItem[];
  /** Sources that could not be read, with the reason. What was known of them before is still among the items. */
  failed: Array<{ source: string; reason: string }>;
  /** Sources with more items than are read. */
  cut: string[];
  /** When the oldest of it was read. */
  readAt: number;
}

const FRESH_FOR = 2 * 60_000;
const MOST_KEPT = 300;

/** Remembers answers for a while. Requests for the same at the same time share one. */
export class SourceCache {
  private readonly kept = new Map<string, { at: number; part: Part }>();
  private readonly running = new Map<string, Promise<{ at: number; part: Part }>>();

  constructor(private readonly now: () => number = Date.now) {}

  clear(): void {
    this.kept.clear();
    this.running.clear();
  }

  known(key: string): { at: number; part: Part } | undefined {
    return this.kept.get(key);
  }

  read(key: string, isForced: boolean, load: () => Promise<Part>): Promise<{ at: number; part: Part }> {
    const kept = this.kept.get(key);
    if (kept && !isForced && this.now() - kept.at < FRESH_FOR) return Promise.resolve(kept);
    const running = this.running.get(key);
    if (running) return running;
    const work = load()
      .then((part) => {
        const entry = { at: this.now(), part };
        if (this.running.get(key) === work) {
          if (this.kept.size >= MOST_KEPT) this.kept.clear();
          this.kept.set(key, entry);
        }
        return entry;
      })
      .finally(() => {
        if (this.running.get(key) === work) this.running.delete(key);
      });
    this.running.set(key, work);
    return work;
  }
}

async function readSource(client: AtlassianClient, source: Source): Promise<Part> {
  if (source.kind === "page") return { items: await client.page(source.value), isCut: false };
  if (source.kind === "jql") return client.issues(source.value);
  if (source.kind === "project") return withHeads(client, await client.ranked(`project = "${source.value}" AND statusCategory != Done`));
  const found = await client.ranked(`key = "${source.value}" OR parent = "${source.value}"`);
  // Above an epic can be an initiative, whose stories are one step further down.
  const epics = found.items.filter(({ kind, ref }) => kind === "epic" && ref !== source.value).map(({ ref }) => `"${ref}"`);
  if (epics.length === 0) return found;
  const below = await client.ranked(`parent in (${epics.join(", ")})`);
  return { items: [...found.items, ...below.items], isCut: found.isCut || below.isCut };
}

/** Adds the epics of stories that are not among the items, such as those that are done. */
async function withHeads(client: AtlassianClient, part: Part): Promise<Part> {
  const known = new Set(part.items.map(({ ref }) => ref));
  const missing = [...new Set(part.items.flatMap(({ kind, parent }) => (kind === "story" && parent && !known.has(parent) ? [parent] : [])))].sort();
  if (missing.length === 0) return part;
  const heads = (await client.byKey(missing)).filter(({ kind }) => kind === "epic");
  return { ...part, items: [...part.items, ...heads] };
}

const pageOf = (ref: string): string | undefined => /^page:(\d+)(?:#.+)?$/.exec(ref)?.[1];

export async function readSources(
  client: AtlassianClient,
  cache: SourceCache,
  sources: readonly string[],
  refs: readonly string[],
  isForced = false,
): Promise<SourceResult> {
  const { site, email } = client.signIn;
  const items = new Map<string, TrackedItem>();
  const failed: SourceResult["failed"] = [];
  const cut: string[] = [];
  const times: number[] = [];

  /** Reads now, and returns how to take the answers over, so that the order does not depend on who answers first. */
  const read = async (names: readonly string[], load: (name: string) => Promise<Part>, isQuiet: boolean): Promise<() => void> => {
    const keyOf = (name: string): string => `${site}|${email}|${name}`;
    const results = await Promise.allSettled(names.map((name) => cache.read(keyOf(name), isForced, () => load(name))));
    const takeOver = (result: (typeof results)[number], index: number): void => {
      const name = names[index];
      if (result.status === "rejected") {
        if (result.reason instanceof AtlassianError && result.reason.trouble === "signIn") throw result.reason;
        if (!isQuiet) failed.push({ source: name, reason: result.reason instanceof Error ? result.reason.message : String(result.reason) });
      }
      const entry = result.status === "fulfilled" ? result.value : cache.known(keyOf(name));
      if (!entry) return;
      times.push(entry.at);
      if (entry.part.isCut) cut.push(name);
      for (const item of entry.part.items) if (!items.has(item.ref)) items.set(item.ref, item);
    };
    return () => results.forEach(takeOver);
  };

  const takeSources = await read(
    sources,
    async (text) => {
      const source = parseSource(text);
      if (!source) throw new Error("this is no key, link or JQL query");
      return readSource(client, source);
    },
    false,
  );
  takeSources();
  // What a design refers to may be done by now, or belong to another project.
  const others = [...new Set(refs)].filter((ref) => !items.has(ref));
  const keys = others.filter((ref) => ISSUE_KEY.test(ref)).sort();
  const pages = [...new Set(others.flatMap((ref) => pageOf(ref) ?? []))].filter((id) => !sources.includes(`page:${id}`));
  const takeRest = await Promise.all([
    keys.length > 0 ? read([keys.join(",")], async () => ({ items: await client.byKey(keys), isCut: false }), true) : () => {},
    read(
      pages.map((id) => `page:${id}`),
      async (page) => ({ items: await client.page(pageOf(page)!), isCut: false }),
      true,
    ),
  ]);
  for (const take of takeRest) take();
  return { items: [...items.values()], failed, cut, readAt: times.length > 0 ? Math.min(...times) : Date.now() };
}
