// The key that signs published versions. It stays on this computer, in the git
// folder, or comes from SLATE_SIGNING_KEY. Pages only take a downloaded version
// that was signed with the key they were built with.

import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { UPDATE_BRANCH } from "../src/core/product/updates.ts";
import { createSigningKey, publicKeyOf } from "../src/core/product/update-package.ts";

const keyFile = async (root: string): Promise<string> =>
  join(resolve(root, (await Bun.$`git -C ${root} rev-parse --git-common-dir`.quiet()).text().trim()), "slate-signing-key.json");

export async function readSigningKey(root: string): Promise<JsonWebKey | null> {
  try {
    return JSON.parse(process.env.SLATE_SIGNING_KEY?.trim() || (await readFile(await keyFile(root), "utf8"))) as JsonWebKey;
  } catch {
    return null;
  }
}

/** The key a page is built with: of this computer, or the one that signed the versions on the branch of `origin`. */
export async function readPublicKey(root: string): Promise<JsonWebKey | null> {
  const own = await readSigningKey(root);
  if (own) return publicKeyOf(own);
  try {
    const published = await Bun.$`git -C ${root} show ${`refs/remotes/origin/${UPDATE_BRANCH}:version.json`}`.quiet().json();
    return published.key ? publicKeyOf(published.key) : null;
  } catch {
    return null;
  }
}

export async function ensureSigningKey(root: string): Promise<JsonWebKey> {
  const known = await readSigningKey(root);
  if (known) return known;
  const key = await createSigningKey();
  await writeFile(await keyFile(root), `${JSON.stringify(key)}\n`, { mode: 0o600, flag: "wx" });
  return key;
}
