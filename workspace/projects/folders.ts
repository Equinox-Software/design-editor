// Folders of this machine, for people who pick one.

import { readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expandHome, SKIP_DIRS } from "../paths.ts";

export interface BrowseResult {
  path: string;
  parent: string | null;
  dirs: Array<{ name: string; path: string }>;
  /** How many designs are right in this folder. */
  designs: number;
}

/** A folder listing for the wizard's local-folder picker. */
export async function browseFolder(rawPath: string): Promise<BrowseResult> {
  const target = resolve(expandHome(rawPath) || homedir());
  const entries = await readdir(target, { withFileTypes: true });
  const dirs = entries
    .filter((entry) => entry.isDirectory() && !SKIP_DIRS.has(entry.name))
    .map((entry) => ({ name: entry.name, path: join(target, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const designs = entries.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".slate")).length;
  return { path: target, parent: dirname(target) === target ? null : dirname(target), dirs, designs };
}

/** The absolute path of a folder a person typed or picked. */
export async function folderAt(rawPath: string): Promise<string> {
  const raw = rawPath.trim();
  if (!raw) throw new Error("a codebase path is required");
  const path = resolve(expandHome(raw));
  const info = await stat(path).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`"${rawPath}" is not a folder`);
  return path;
}
