// Fetches the newest version with the git access of this computer and puts it
// beside the built page, which finds it there the next time it looks.

import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readPackage } from "../../src/core/product/update-package.ts";
import { PACKAGE_FILE, UPDATE_BRANCH, type Version } from "../../src/core/product/updates.ts";

/** Nobody is there to answer when the computer runs this by itself. */
const UNATTENDED = { GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", SSH_ASKPASS_REQUIRE: "never" };

/** Writes a file so that nobody reads half of it. */
export async function replaceFile(file: string, text: string): Promise<void> {
  await writeFile(`${file}.part`, text);
  await rename(`${file}.part`, file);
}

export async function fetchUpdate(root: string, page = join(root, "dist")): Promise<Version> {
  const env = { ...process.env, ...UNATTENDED };
  await Bun.$`git -C ${root} fetch --quiet --no-tags origin ${UPDATE_BRANCH}`.env(env).quiet();
  const text = await Bun.$`git -C ${root} show ${`FETCH_HEAD:${PACKAGE_FILE}`}`.quiet().text();
  const found = readPackage(text);
  if (!found) throw new Error(`The branch ${UPDATE_BRANCH} has no signed version.`);
  await mkdir(page, { recursive: true });
  await replaceFile(join(page, PACKAGE_FILE), text);
  return found.version;
}
