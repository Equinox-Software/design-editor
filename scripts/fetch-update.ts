// Fetches the newest version with the git access of this computer and puts it
// beside the built page, which finds it there the next time it looks.
// Run: bun run update:fetch [remote], `origin` by default

import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readPackage } from "../src/core/product/update-package.ts";
import { PACKAGE_FILE, UPDATE_BRANCH, type Version } from "../src/core/product/updates.ts";

export async function fetchUpdate(root: string, remote: string, folder = join(root, "dist")): Promise<Version> {
  await Bun.$`git -C ${root} fetch --quiet --no-tags ${remote} ${UPDATE_BRANCH}`.quiet();
  const text = await Bun.$`git -C ${root} show ${`FETCH_HEAD:${PACKAGE_FILE}`}`.quiet().text();
  const found = readPackage(text);
  if (!found) throw new Error(`The branch ${UPDATE_BRANCH} has no signed version.`);
  await mkdir(folder, { recursive: true });
  const file = join(folder, PACKAGE_FILE);
  await writeFile(`${file}.part`, text);
  await rename(`${file}.part`, file);
  return found.version;
}

if (import.meta.main) {
  try {
    const { commit, date } = await fetchUpdate(join(import.meta.dir, ".."), process.argv[2] ?? "origin");
    console.log(`the version ${commit.slice(0, 8)} of ${date} is beside dist/index.html`);
  } catch (error) {
    console.error(error instanceof Bun.$.ShellError ? error.stderr.toString() : error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
