// What an address of a git repository tells about where it is kept. Pure data.

export type GitHost = "github" | "gitlab" | "bitbucket" | "other";

export const GIT_HOSTS: ReadonlyArray<{ id: GitHost; label: string; example: string; create: string | null }> = [
  { id: "github", label: "GitHub", example: "https://github.com/your-name/designs.git", create: "https://github.com/new" },
  { id: "gitlab", label: "GitLab", example: "https://gitlab.com/your-name/designs.git", create: "https://gitlab.com/projects/new#blank_project" },
  { id: "bitbucket", label: "Bitbucket", example: "https://bitbucket.org/your-team/designs.git", create: "https://bitbucket.org/repo/create" },
  { id: "other", label: "Other", example: "ssh://git@git.example.com/designs.git", create: null },
];

export interface Repository {
  host: string;
  path: string;
  /** The project, or `~` and a user, on a Bitbucket server of one's own. */
  server?: { owner: string; repo: string };
}

/** Bitbucket Data Center clones from port 7999 over SSH and below /scm/ over HTTPS. */
const BITBUCKET_SSH_PORT = "7999";

/** Host and path of an address; null for a folder on this machine. */
export function readRepository(url: string): Repository | null {
  const short = /^(?:[\w.-]+@)?([\w.-]+\.[a-z]{2,}):(?!\/)(.+)$/i.exec(url);
  const long = /^(?:https?|ssh):\/\/(?:[^@/]*@)?([\w.-]+)(?::(\d+))?\/(.+)$/i.exec(url);
  const [host, port, found] = short ? [short[1], "", short[2]] : long ? long.slice(1) : [];
  if (!host || !found) return null;
  const path = found.replace(/\.git\/?$|\/$/, "");
  const [, owner, repo] = (port === BITBUCKET_SSH_PORT || path.startsWith("scm/") ? /^(?:scm\/)?([^/]+)\/([^/]+)$/.exec(path) : null) ?? [];
  return { host: host.toLowerCase(), path, ...(owner && repo ? { server: { owner, repo } } : {}) };
}

export function hostOf(url: string): GitHost {
  const { host = "", server } = readRepository(url) ?? {};
  if (host === "github.com") return "github";
  if (host === "bitbucket.org" || server) return "bitbucket";
  return /(?:^|\.)gitlab\./.test(host) ? "gitlab" : "other";
}

/** The page of the repository, where the host is known to have one under the same path. */
export function webAddress(url: string): string | null {
  const address = readRepository(url);
  if (address?.server) {
    const { owner, repo } = address.server;
    return `https://${address.host}/${owner.startsWith("~") ? `users/${owner.slice(1)}` : `projects/${owner}`}/repos/${repo}`;
  }
  return address && hostOf(url) !== "other" ? `https://${address.host}/${address.path}` : null;
}

export function commitAddress(url: string, hash: string): string | null {
  const web = webAddress(url);
  const between = { github: "commit", gitlab: "-/commit", bitbucket: "commits", other: "" }[hostOf(url)];
  return web && `${web}/${between}/${hash}`;
}

/** Short enough for a list: "github.com/your-name/designs". */
export function shortAddress(url: string): string {
  const address = readRepository(url);
  return address ? `${address.host}/${address.path}` : url;
}

/** Hides a password in an address. */
export const withoutPassword = (url: string): string => url.replace(/^(\w+:\/\/[^:@/]*):[^@/]*@/, "$1@");

/** The name of a repository: the last part of its address without .git. */
export function repoNameFromUrl(url: string): string {
  const parts = url
    .trim()
    .replace(/\/+$/, "")
    .split(/[/\\:]/)
    .filter(Boolean);
  return (parts.pop() ?? "").replace(/\.git$/i, "");
}
