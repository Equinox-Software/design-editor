// Puts the newest build on the tag that pages opened from disk update from.
// The tag only ever holds that one build, so the history of the code stays small.
// Run: bun run publish:web [remote or address], `origin` by default

import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publicKeyOf, signVersion, writePackage } from "../src/core/product/update-package.ts";
import { PACKAGE_FILE, readPublished, UPDATE_REF } from "../src/core/product/updates.ts";
import { buildStatic } from "./build-static.ts";
import { ensureSigningKey, readSigningKey } from "./signing-key.ts";

const FILES = ["index.html", "version.json", "changelog.md"];

export async function publishBuild(root: string, remote: string): Promise<string> {
  const git = async (folder: string, ...args: string[]): Promise<string> => (await Bun.$`git -C ${folder} ${args}`.quiet()).text().trim();
  if (await git(root, "status", "--porcelain")) throw new Error("Commit your changes first: a build is known by its commit.");
  const address = (await git(root, "remote")).split("\n").includes(remote) ? await git(root, "remote", "get-url", remote) : remote;
  const [name, email] = await Promise.all([git(root, "config", "user.name"), git(root, "config", "user.email")]);

  // A key made in CI would be gone with the next run.
  const key = process.env.CI ? await readSigningKey(root) : await ensureSigningKey(root);
  const folder = await mkdtemp(join(tmpdir(), "slate-publish-"));
  try {
    const [out, web] = [join(folder, "dist"), join(folder, "web")];
    await Promise.all([buildStatic({ root, out, quiet: true }), mkdir(web)]);
    const version = readPublished(JSON.parse(await readFile(join(out, "version.json"), "utf8")));
    const page = await readFile(join(out, "index.html"));
    if (!version || createHash("sha256").update(page).digest("hex") !== version.sha256) throw new Error("The build is not complete.");
    await Promise.all(FILES.map((file) => cp(join(out, file), join(web, file))));
    if (key) {
      await writeFile(join(web, "version.json"), `${JSON.stringify({ ...version, key: publicKeyOf(key) }, null, 2)}\n`);
      await writeFile(join(web, PACKAGE_FILE), writePackage({ version, page: page.toString(), signature: await signVersion(version, key) }));
    }
    await git(web, "init", "-q");
    await git(web, "add", ".");
    await git(web, "-c", `user.name=${name}`, "-c", `user.email=${email}`, "-c", "core.autocrlf=false", "commit", "-qm", `Build of ${version.commit}`);
    await git(web, "push", "--force", address, `HEAD:refs/tags/${UPDATE_REF}`);
    return version.commit;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    console.log(`published the build of ${await publishBuild(join(import.meta.dir, ".."), process.argv[2] ?? "origin")}`);
  } catch (error) {
    console.error(error instanceof Bun.$.ShellError ? error.stderr.toString() : error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
