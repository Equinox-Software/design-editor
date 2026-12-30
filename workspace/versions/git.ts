// Runs git in a project folder and turns changes into versions.

import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { exists, WORKSPACE_FILE } from "../paths.ts";

export interface HistoryEntry {
  hash: string;
  short: string;
  subject: string;
  author: string;
  /** ISO date of the commit. */
  date: string;
}

// ------------------------------------------------------------------ versions
//
// A workspace is also a git repository: every save through the editor becomes a
// commit, so the Projects tab can show the history of a workspace's UI changes
// and bring an old version back. Versioning is best effort - a save must never
// fail because git did.

export interface GitResult {
  /** Null when it was stopped for taking too long. */
  code: number | null;
  stdout: string;
  stderr: string;
}

export async function git(dir: string, args: string[], timeout?: number): Promise<GitResult> {
  const proc = Bun.spawn(["git", "--no-optional-locks", ...args], {
    windowsHide: true,
    cwd: dir,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
    timeout,
  });
  const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  return { code: proc.signalCode ? null : code, stdout, stderr };
}

/** Git work that makes a commit. A machine without a git identity still gets versions, under a tool name. */
export async function gitAsAuthor(dir: string, args: string[]): Promise<GitResult> {
  const result = await git(dir, args);
  if (result.code === 0 || !/who you are|auto-detect|empty ident/i.test(result.stderr)) return result;
  return git(dir, ["-c", "user.name=Slate", "-c", "user.email=slate@localhost", ...args]);
}

export async function isRepo(dir: string): Promise<boolean> {
  return exists(join(dir, ".git"));
}

export async function ensureRepo(dir: string): Promise<void> {
  if (await isRepo(dir)) return;
  let init = await git(dir, ["init", "-q", "-b", "main"]);
  if (init.code !== 0) init = await git(dir, ["init", "-q"]); // git before 2.28 has no -b
  if (init.code !== 0) throw new Error(`git init failed: ${init.stderr.trim()}`);
}

/**
 * Keeps the workspace settings out of the versions: the codebase link is
 * machine-local configuration, and restoring an old design version should not
 * silently drop it. `.git/info/exclude` is local, so imported repos stay clean.
 */
async function ignoreWorkspaceMeta(dir: string): Promise<void> {
  const exclude = join(dir, ".git", "info", "exclude");
  const current = await Bun.file(exclude)
    .text()
    .catch(() => "");
  if (current.split("\n").some((line) => line.trim() === WORKSPACE_FILE)) return;
  await mkdir(dirname(exclude), { recursive: true });
  await Bun.write(exclude, `${current}${current && !current.endsWith("\n") ? "\n" : ""}${WORKSPACE_FILE}\n`);
}

export const LOG_FORMAT = "%H%x1f%s%x1f%aI%x1f%an";

export function parseLogEntry(line: string): HistoryEntry {
  const [hash, subject, date, author] = line.split("\x1f");
  return { hash: hash ?? "", short: (hash ?? "").slice(0, 7), subject: subject ?? "", date: date ?? "", author: author ?? "" };
}

// Git operations on one workspace run one at a time; parallel saves would
// otherwise fight over the index lock.
const commitQueues = new Map<string, Promise<unknown>>();

/** Runs git work on a workspace after what is already waiting for it. */
export function inRepository<T>(dir: string, work: () => Promise<T>): Promise<T> {
  const next = (commitQueues.get(dir) ?? Promise.resolve()).catch(() => {}).then(work);
  commitQueues.set(dir, next);
  void next
    .catch(() => {})
    .then(() => {
      if (commitQueues.get(dir) === next) commitQueues.delete(dir);
    });
  return next;
}

/** Commits what Slate changed in a workspace; tells whether there was something. */
export const commitWorkspace = (dir: string, message: string): Promise<boolean> => inRepository(dir, () => commitNow(dir, message)).catch(() => false);

/** Like `commitWorkspace`, for when there probably is no change: finding none takes a single git process. */
export const commitIfChanged = (dir: string, message: string): Promise<boolean> =>
  inRepository(dir, async () => {
    await prepareRepo(dir);
    return (await hasChanges(dir)) && (await commitNow(dir, message));
  }).catch(() => false);

/** Like `commitWorkspace`; resolves to the new commit or null. */
export const commitVersion = (dir: string, message: string): Promise<HistoryEntry | null> =>
  inRepository(dir, async () => {
    if (!(await commitNow(dir, message))) return null;
    const head = await git(dir, ["log", "-1", `--format=${LOG_FORMAT}`]);
    return head.code === 0 ? parseLogEntry(head.stdout.trim()) : null;
  }).catch(() => null);

async function prepareRepo(dir: string): Promise<void> {
  await ensureRepo(dir);
  await ignoreWorkspaceMeta(dir);
}

const hasChanges = async (dir: string): Promise<boolean> => (await git(dir, ["status", "--porcelain", "--untracked-files=normal"])).stdout.trim() !== "";

async function commitNow(dir: string, message: string): Promise<boolean> {
  await prepareRepo(dir);
  // Git refuses a commit without a change, except for one that ends a merge somebody has begun.
  if ((await exists(join(dir, ".git", "MERGE_HEAD"))) && !(await hasChanges(dir))) return false;
  if ((await git(dir, ["add", "-A"])).code !== 0) return false;
  return (await gitAsAuthor(dir, ["commit", "-q", "--no-verify", "-m", message])).code === 0;
}
