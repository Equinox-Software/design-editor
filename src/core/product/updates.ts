// Newer builds of the single-file editor: what a build knows about itself, and
// where a git repository offers the files of the newest one. Pure data.

import { hostOf, readRepository, webAddress } from "../../shared/git-hosts.ts";

export interface Version {
  commit: string;
  /** When the commit was made, as ISO 8601. */
  date: string;
}

export interface UpdateSource {
  /** Address of a git repository. */
  url: string;
  /** The branch or tag that holds only the built files. */
  branch: string;
}

export interface BuildInfo extends Version {
  source: UpdateSource;
  /** Signed versions from a downloads folder have to fit this key. */
  key?: JsonWebKey;
  /** The downloads folder of the computer the page was built on, for pages that stay there. */
  downloads?: string;
}

/** What `version.json` says about the `index.html` beside it. */
export interface PublishedVersion extends Version {
  sha256: string;
  size: number;
}

/** The tag that holds only the newest build. */
export const UPDATE_REF = "web";
/** The newest version in one signed file. */
export const PACKAGE_FILE = "slate-update.html";
export type UpdateFile = "index.html" | "version.json" | "changelog.md";

export const isNewer = (published: Version, own: Version): boolean =>
  published.commit !== own.commit && Date.parse(published.date) > (Date.parse(own.date) || 0);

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

/** What a page says about itself; null when it is not a version of Slate. */
export function readPage(page: string): { version: Version; changelog: string } | null {
  const [, assets] = /<script id="slate-embedded-assets">globalThis\.__SLATE_ASSETS__ = (.+);<\/script>/.exec(page) ?? [];
  if (!assets) return null;
  try {
    const { build, docs } = JSON.parse(assets) as { build?: Partial<Version>; docs?: { pages?: Record<string, string> } };
    const { commit, date } = build ?? {};
    if (!commit || !date || Number.isNaN(Date.parse(date))) return null;
    return { version: { commit, date }, changelog: docs?.pages?.changelog ?? "" };
  } catch {
    return null;
  }
}

/**
 * Where a person downloads the newest version from a Bitbucket server with
 * their own sign-in. Null for the other hosts.
 */
export function signedInAddress({ url, branch }: UpdateSource): string | null {
  const web = readRepository(url)?.server && isBranchName(branch) ? webAddress(url) : null;
  return web && `${web}/raw/${PACKAGE_FILE}?at=${encodeURIComponent(branch)}`;
}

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
