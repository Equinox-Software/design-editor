// Newer builds of the single-file editor: what a build knows about itself, and
// where a git repository offers the files of the newest one. Pure data.

import { hostOf, readRepository } from "../../shared/git-hosts.ts";

export interface Version {
  commit: string;
  /** When the commit was made, as ISO 8601. */
  date: string;
}

export interface UpdateSource {
  /** Address of a git repository. */
  url: string;
  /** The branch that holds only the built files. */
  branch: string;
}

export interface BuildInfo extends Version {
  source: UpdateSource;
}

/** What `version.json` says about the `index.html` beside it. */
export interface PublishedVersion extends Version {
  sha256: string;
  size: number;
}

export const UPDATE_BRANCH = "web";
export type UpdateFile = "index.html" | "version.json" | "changelog.md";

export const isNewer = (published: Version, own: Version): boolean =>
  published.commit !== own.commit && Date.parse(published.date) > (Date.parse(own.date) || 0);

/** The text only the page of this build has in it. */
export const buildMark = ({ commit, date }: Version): string => `"build":{"commit":${JSON.stringify(commit)},"date":${JSON.stringify(date)}`;

export function readPublished(raw: unknown): PublishedVersion | null {
  const { commit, date, sha256, size } = (raw ?? {}) as Partial<PublishedVersion>;
  const isValid =
    typeof commit === "string" &&
    commit !== "" &&
    typeof date === "string" &&
    !Number.isNaN(Date.parse(date)) &&
    typeof sha256 === "string" &&
    /^[0-9a-f]{64}$/.test(sha256) &&
    typeof size === "number";
  return isValid ? { commit, date, sha256, size } : null;
}

export const isBranchName = (name: string): boolean => /^(?![-/.])[\w./-]+(?<![/.])$/.test(name) && !name.includes("..") && !name.includes("//");

/**
 * Where a page may read a file of a repository without signing in. Null for
 * hosts that let no page of another address read them, such as Bitbucket servers.
 */
export function updateAddress({ url, branch }: UpdateSource, file: UpdateFile): string | null {
  const repository = readRepository(url);
  if (!repository || !isBranchName(branch)) return null;
  const { host, path } = repository;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const ref = branch.split("/").map(encodeURIComponent).join("/");
  if (host === "github.com") return `https://raw.githubusercontent.com/${encoded}/${ref}/${file}`;
  if (host === "bitbucket.org") return `https://api.bitbucket.org/2.0/repositories/${encoded}/src/${ref}/${file}`;
  if (hostOf(url) === "gitlab")
    return `https://${host}/api/v4/projects/${encodeURIComponent(path)}/repository/files/${encodeURIComponent(file)}/raw?ref=${encodeURIComponent(branch)}`;
  return null;
}
