// The version of a design file that a change is compared with.

import { basename, dirname } from "node:path";
import { git, LOG_FORMAT, parseLogEntry } from "./git.ts";

export interface Baseline {
  text: string;
  /** Which version it is, for a person to read. */
  label: string;
}

const MOST_VERSIONS = 20;

const withPlainBreaks = (text: string): string => text.replaceAll("\r\n", "\n");

async function versionSince(dir: string, name: string, since: string): Promise<Baseline | null> {
  const commit = `${since}^{commit}`;
  if (since.startsWith("-") || (await git(dir, ["rev-parse", "--verify", "--quiet", commit])).code !== 0) throw new Error(`there is no version "${since}"`);
  const shown = await git(dir, ["show", `${commit}:./${name}`]);
  return shown.code === 0 ? { text: shown.stdout, label: since } : null;
}

/** The file as it was in the commit or branch `since`, or else its newest version that differs from `text`. Null when there is none. */
export async function savedVersion(path: string, text: string, since?: string): Promise<Baseline | null> {
  const [dir, name] = [dirname(path), basename(path)];
  if (since !== undefined) return versionSince(dir, name, since);
  const log = await git(dir, ["log", `-n${MOST_VERSIONS}`, `--format=${LOG_FORMAT}`, "--", `:(literal)${name}`]);
  if (log.code !== 0) return null;
  for (const { hash, short, subject, date } of log.stdout.split("\n").filter(Boolean).map(parseLogEntry)) {
    const shown = await git(dir, ["show", `${hash}:./${name}`]);
    if (shown.code === 0 && withPlainBreaks(shown.stdout) !== withPlainBreaks(text))
      return { text: shown.stdout, label: `${short} "${subject}" of ${date.slice(0, 10)}` };
  }
  return null;
}
