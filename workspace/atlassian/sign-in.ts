// The sign-in for Jira and Confluence. It stays on this machine, in a file only its owner can read.

import { chmod, mkdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type SignIn, siteHost } from "./client.ts";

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

/** Whether it is connected, as whom and to what. Never tells the token. */
export async function describeSignIn(file: string): Promise<object> {
  const signIn = await readSignIn(file);
  if (!signIn) return { connected: false };
  const { site, email, name = "", jira = true, confluence = true } = signIn;
  return { connected: true, site, email, name, jira, confluence };
}
