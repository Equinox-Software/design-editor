// The versions of a project, and bringing back an older one.

import { exists, guardWorkspacePath, insideProject, projectDir } from "./files.ts";
import { commitWorkspace, git, type HistoryEntry, isRepo, LOG_FORMAT, parseLogEntry } from "./git.ts";

export interface CommitDetail {
  entry: HistoryEntry;
  files: Array<{ path: string; additions: number; deletions: number }>;
  patch: string;
}

/** Agents and other programs write files without making a version of them. */
export const commitOthersWork = (dir: string): Promise<HistoryEntry | null> => commitWorkspace(dir, "Edited outside of Slate");

/** Recent commits of a workspace, newest first; empty when it has none. */
export async function projectHistory(root: string, name: string, file: string | null = null, limit = 50): Promise<HistoryEntry[]> {
  const dir = projectDir(root, name);
  if (!(await exists(dir)) || !(await isRepo(dir))) return [];
  await commitOthersWork(dir);
  const log = await git(dir, ["log", `-n${limit}`, `--format=${LOG_FORMAT}`, ...(file === null ? [] : ["--", `:(literal)${file}`])]);
  // An empty repository exits non-zero: there simply is no history yet.
  if (log.code !== 0) return [];
  return log.stdout.split("\n").filter(Boolean).map(parseLogEntry);
}

const COMMIT_HASH = /^[0-9a-f]{4,40}$/i;

function commitHash(raw: string): string {
  const hash = raw.trim();
  if (!COMMIT_HASH.test(hash)) throw new Error(`"${raw}" is not a commit`);
  return hash;
}

async function existingCommit(dir: string, name: string, raw: string): Promise<string> {
  const commit = commitHash(raw);
  const known = await git(dir, ["rev-parse", "--verify", "--quiet", `${commit}^{commit}`]);
  if (known.code !== 0) throw new Error(`no commit ${raw} in "${name}"`);
  return commit;
}

const MAX_PATCH = 200_000;

/** One commit with its changed files and patch (capped for the browser). */
export async function projectCommit(root: string, name: string, hash: string): Promise<CommitDetail> {
  const dir = projectDir(root, name);
  const commit = await existingCommit(dir, name, hash);
  const shown = await git(dir, ["show", "--no-color", "--no-ext-diff", `--format=${LOG_FORMAT}`, "--patch", commit]);
  if (shown.code !== 0) throw new Error(shown.stderr.trim() || `no commit ${hash} in "${name}"`);
  const [header, ...body] = shown.stdout.split("\n");
  const stats = await git(dir, ["show", "--no-color", "--format=", "--numstat", commit]);
  const files = stats.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [additions, deletions, path] = line.split("\t");
      return { path: path ?? "", additions: Number(additions) || 0, deletions: Number(deletions) || 0 };
    });
  let patch = body.join("\n");
  if (patch.length > MAX_PATCH) patch = `${patch.slice(0, MAX_PATCH)}\n… diff truncated …`;
  return { entry: parseLogEntry(header), files, patch };
}

/** A design as it was in a commit. */
export async function projectFileAt(root: string, name: string, hash: string, relative: string): Promise<string> {
  guardWorkspacePath(relative);
  const dir = projectDir(root, name);
  insideProject(dir, relative);
  const commit = await existingCommit(dir, name, hash);
  const shown = await git(dir, ["show", `${commit}:./${relative.replaceAll("\\", "/")}`]);
  if (shown.code !== 0) throw new Error(`"${relative}" did not exist in ${hash}`);
  return shown.stdout;
}

/** Puts a commit's files back and records that as a new commit. */
export async function restoreCommit(root: string, name: string, hash: string): Promise<HistoryEntry | null> {
  const dir = projectDir(root, name);
  const commit = await existingCommit(dir, name, hash);
  const subject = await git(dir, ["log", "-1", "--format=%s", commit]);
  if (subject.code !== 0) throw new Error(subject.stderr.trim() || `no commit ${hash} in "${name}"`);
  // Exactly the index/worktree half of `git reset --hard <hash>`, without moving
  // HEAD - the history stays append-only.
  const restored = await git(dir, ["read-tree", "--reset", "-u", commit]);
  if (restored.code !== 0) throw new Error(restored.stderr.trim() || "could not restore the commit");
  return commitWorkspace(dir, `Restore ${commit.slice(0, 7)}${subject.stdout.trim() ? `: ${subject.stdout.trim()}` : ""}`);
}
