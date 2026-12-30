// Sends the versions of a workspace to a repository elsewhere, and brings back
// what others pushed there. Git signs in the way it does in a terminal, with
// the credential manager or SSH key of this machine; nothing of it is kept here.
//
//   GET    /api/projects/<name>/remote       where it goes, and what is not there yet
//   PUT    /api/projects/<name>/remote       set it up { url, branch, autoPush }
//   DELETE /api/projects/<name>/remote       stop
//   POST   /api/projects/<name>/remote/push  bring in what is new there, then push
//   POST   /api/projects/<name>/remote/pull  only bring in what is new there

import { isAbsolute } from "node:path";
import { isLocalRequest } from "./local-requests.ts";
import { commitOthersWork } from "../workspace/versions.ts";
import { ensureRepo, git, gitAsAuthor, inRepository, type GitResult } from "../workspace/git.ts";
import { jsonBody } from "./http.ts";
import { projectFolder, projectsRoot, readMeta, updateMeta } from "../workspace/files.ts";
import { parseDesign } from "../src/core/format/parse.ts";
import { withoutPassword } from "../src/shared/git-hosts.ts";

export interface RemoteInfo {
  /** Null when nothing is set up; `suggested` may then name the repository the project came from. */
  url: string | null;
  suggested: string | null;
  branch: string;
  autoPush: boolean;
  /** Versions only here, and only there as far as is known since the last exchange. */
  ahead: number;
  behind: number;
}

export interface Exchange extends RemoteInfo {
  pushed: number;
  pulled: number;
}

const REMOTE = "origin";
const DEFAULT_BRANCH = "main";
/** Beside the code of an imported repository, designs get a branch of their own. */
const SHARED_BRANCH = "slate-designs";
/** Long enough for the credential manager to ask in a window. */
const NETWORK_TIMEOUT = 180_000;

async function run(dir: string, args: string[], timeout?: number): Promise<string> {
  const result = await git(dir, args, timeout);
  if (result.code !== 0) throw new Error(reasonOf(result));
  return result.stdout.trim();
}

function reasonOf({ stderr, code }: GitResult, url = ""): string {
  if (/Authentication failed|could not read (?:Username|Password)|Permission denied|terminal prompts disabled|returned error: 40[13]/i.test(stderr))
    return /bitbucket\.org/i.test(url + stderr)
      ? "Bitbucket did not accept the sign-in. It takes an API token with access to repositories instead of your password. Pull once from a terminal and enter it there, or use an SSH address"
      : "Git could not sign in. Push once from a terminal, so that git knows your sign-in, or use an SSH address";
  if (/not found|does not exist|does not appear to be a git repository|Could not resolve/i.test(stderr))
    return "The repository was not found, or you may not see it";
  const lines = stderr.trim().split("\n");
  return (
    withoutPassword((lines.find((line) => /^(?:fatal|error|remote: error):/.test(line)) ?? lines.at(-1) ?? "").replace(/^(?:fatal|error): /, "")) ||
    (code === null ? "Git took too long" : `Git stopped with ${code}`)
  );
}

function checkUrl(raw: string): string {
  const url = raw.trim();
  const isKnown = /^(?:https?|ssh):\/\/[^\s]+$/i.test(url) || /^[\w.-]+@[\w.-]+:[^\s:][^\s]*$/.test(url) || isAbsolute(url);
  if (!isKnown || url.startsWith("-")) throw new Error("Enter the address you would clone, such as https://github.com/your-name/designs.git");
  if (withoutPassword(url) !== url) throw new Error("Leave the password out of the address: git keeps your sign-in itself");
  return url;
}

const trackingRef = (branch: string): string => `refs/remotes/${REMOTE}/${branch}`;

async function counts(dir: string, branch: string): Promise<{ ahead: number; behind: number }> {
  const both = await git(dir, ["rev-list", "--left-right", "--count", `${trackingRef(branch)}...HEAD`]);
  if (both.code === 0) {
    const [behind, ahead] = both.stdout.trim().split(/\s+/).map(Number);
    return { ahead, behind };
  }
  return { ahead: Number((await git(dir, ["rev-list", "--count", "HEAD"])).stdout) || 0, behind: 0 };
}

/** The address git keeps, which may hold a password. */
async function remoteAddress(dir: string): Promise<string | null> {
  const known = await git(dir, ["config", "--local", "--get", `remote.${REMOTE}.url`]);
  return known.code === 0 ? known.stdout.trim() : null;
}

type RemoteSetup = Omit<RemoteInfo, "ahead" | "behind">;

async function setupOf(dir: string, address: string | null): Promise<RemoteSetup> {
  const { remote } = await readMeta(dir);
  const url = address ? withoutPassword(address) : null;
  if (!remote?.branch || !url) return { url: null, suggested: url, branch: url ? SHARED_BRANCH : DEFAULT_BRANCH, autoPush: false };
  return { url, suggested: null, branch: remote.branch, autoPush: remote.autoPush === true };
}

async function remoteInfo(dir: string, address?: string): Promise<RemoteInfo> {
  const setup = await setupOf(dir, address ?? (await remoteAddress(dir)));
  return { ...setup, ...(setup.url ? await counts(dir, setup.branch) : { ahead: 0, behind: 0 }) };
}

async function setRemote(dir: string, input: Record<string, unknown>): Promise<RemoteInfo> {
  const branch = String(input.branch ?? "").trim() || DEFAULT_BRANCH;
  await ensureRepo(dir);
  if (branch.startsWith("-") || (await git(dir, ["check-ref-format", `refs/heads/${branch}`])).code !== 0)
    throw new Error(`"${branch}" is no name for a branch`);
  const before = await remoteAddress(dir);
  const typed = String(input.url ?? "").trim();
  // An imported address may hold a password that was never shown.
  const url = before !== null && typed === withoutPassword(before) ? before : checkUrl(typed);
  const reached = await git(dir, ["ls-remote", "--heads", url], NETWORK_TIMEOUT);
  if (reached.code !== 0) throw new Error(reasonOf(reached, url));
  if (before === null) await run(dir, ["remote", "add", REMOTE, url]);
  else if (before !== url) {
    await run(dir, ["remote", "set-url", REMOTE, url]);
    await git(dir, ["update-ref", "-d", trackingRef(branch)]);
  }
  await updateMeta(dir, { remote: { branch, autoPush: input.autoPush === true } });
  return remoteInfo(dir, url);
}

/** Merges what was pushed by others; leaves everything as it was when that is not possible. Tells how many versions are only here then. */
async function bringIn(dir: string, branch: string): Promise<{ pulled: number; ahead: number }> {
  const fetched = await git(dir, ["fetch", "--quiet", "--no-tags", REMOTE, `+refs/heads/${branch}:${trackingRef(branch)}`], NETWORK_TIMEOUT);
  if (fetched.code !== 0) {
    if (!/couldn't find remote ref/i.test(fetched.stderr)) throw new Error(reasonOf(fetched));
    await git(dir, ["update-ref", "-d", trackingRef(branch)]);
    return { pulled: 0, ahead: (await counts(dir, branch)).ahead };
  }
  const { ahead, behind } = await counts(dir, branch);
  if (behind === 0) return { pulled: 0, ahead };
  if ((await git(dir, ["merge-base", trackingRef(branch), "HEAD"])).code !== 0)
    throw new Error(`The branch "${branch}" already holds something else. Choose another branch`);
  if (ahead === 0) {
    await run(dir, ["merge", "--quiet", "--ff-only", trackingRef(branch)]);
    return { pulled: behind, ahead: 0 };
  }
  const before = await run(dir, ["rev-parse", "HEAD"]);
  const merged = await gitAsAuthor(dir, ["merge", "--quiet", "--no-commit", "--no-ff", trackingRef(branch)]);
  const broken =
    merged.code === 0 ? await unreadable(dir, before) : (await git(dir, ["diff", "--name-only", "--diff-filter=U"])).stdout.split("\n").filter(Boolean);
  if (merged.code !== 0 || broken.length > 0) {
    await git(dir, ["merge", "--abort"]);
    throw new Error(
      broken.length > 0 ? `${broken.join(", ")} was changed here and there at the same place. Push to another branch, or merge it with git` : reasonOf(merged),
    );
  }
  const commit = await gitAsAuthor(dir, ["commit", "--quiet", "--no-verify", "-m", `Merge ${branch}`]);
  if (commit.code !== 0) throw new Error(reasonOf(commit));
  return { pulled: behind, ahead: ahead + 1 };
}

/** Designs that git merged line by line into something that is none any more. */
async function unreadable(dir: string, since: string): Promise<string[]> {
  const changed = (await run(dir, ["-c", "core.quotePath=false", "diff", "--name-only", "--diff-filter=d", since]))
    .split("\n")
    .filter((file) => file.endsWith(".slate"));
  const broken: string[] = [];
  for (const file of changed) {
    try {
      parseDesign(await Bun.file(`${dir}/${file}`).text());
    } catch {
      broken.push(file);
    }
  }
  return broken;
}

export async function exchange(dir: string, isPush: boolean): Promise<Exchange> {
  const setup = await setupOf(dir, await remoteAddress(dir));
  const { branch } = setup;
  if (!setup.url) throw new Error("No repository is set up for this project");
  await commitOthersWork(dir);
  return inRepository(dir, async () => {
    const { pulled, ahead } = await bringIn(dir, branch);
    if (!isPush || ahead === 0) return { ...setup, ahead, behind: 0, pushed: 0, pulled };
    await run(dir, ["push", "--quiet", "--no-verify", REMOTE, `HEAD:refs/heads/${branch}`], NETWORK_TIMEOUT);
    return { ...setup, ...(await counts(dir, branch)), pushed: ahead, pulled };
  });
}

export async function handleRemoteRequest(
  request: Request,
  { address, root = projectsRoot() }: { address: string | null; root?: string },
): Promise<Response | null> {
  const match = /^\/api\/projects\/([^/]+)\/remote(?:\/(push|pull))?$/.exec(new URL(request.url).pathname);
  if (!match) return null;
  if (!isLocalRequest(request, address)) return Response.json({ error: "A repository can only be used from the machine the editor runs on" }, { status: 403 });
  try {
    const dir = await projectFolder(root, decodeURIComponent(match[1]));
    if (match[2]) return request.method === "POST" ? Response.json(await exchange(dir, match[2] === "push")) : new Response("Not found", { status: 404 });
    if (request.method === "PUT") return Response.json(await setRemote(dir, await jsonBody(request)));
    if (request.method === "DELETE") await updateMeta(dir, { remote: undefined });
    return Response.json(await remoteInfo(dir));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
