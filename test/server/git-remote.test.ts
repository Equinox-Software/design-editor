import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleRemoteRequest } from "../../server/git-remote.ts";
import { readProjectFile } from "../../workspace/projects/projects.ts";
import { exchange, type Exchange, type RemoteInfo } from "../../workspace/versions/remote.ts";
import { git } from "../../workspace/versions/git.ts";
import { projectHistory } from "../../workspace/versions/history.ts";
import { writeProjectFile } from "../../workspace/versions/save.ts";
import { copyOf, preparedProject } from "./prepared.ts";
import { commitAddress, hostOf, shortAddress, webAddress, withoutPassword } from "../../src/shared/git-hosts.ts";

// Every test runs dozens of git commands.
setDefaultTimeout(180_000);

describe("addresses", () => {
  test.each([
    ["https://github.com/acme/shop.git", "github", "https://github.com/acme/shop"],
    ["git@github.com:acme/shop.git", "github", "https://github.com/acme/shop"],
    ["https://someone@bitbucket.org/acme/shop.git", "bitbucket", "https://bitbucket.org/acme/shop"],
    ["https://gitlab.example.com/a/b/shop", "gitlab", "https://gitlab.example.com/a/b/shop"],
    ["ssh://git@git.example.com:7999/web/shop.git", "bitbucket", "https://git.example.com/projects/web/repos/shop"],
    ["ssh://git@git.example.com:7999/~ann/shop.git", "bitbucket", "https://git.example.com/users/ann/repos/shop"],
    ["https://ann@git.example.com/scm/web/shop.git", "bitbucket", "https://git.example.com/projects/web/repos/shop"],
    ["ssh://git@git.example.com:22/a/shop.git", "other", null],
    ["C:\\repos\\shop.git", "other", null],
  ])("%s", (url, host, web) => {
    expect(hostOf(url)).toBe(host as never);
    expect(webAddress(url)).toBe(web);
  });

  test("link to a version and stay short", () => {
    expect(commitAddress("git@gitlab.com:acme/shop.git", "abc")).toBe("https://gitlab.com/acme/shop/-/commit/abc");
    expect(commitAddress("ssh://git@git.example.com:7999/web/shop.git", "abc")).toBe("https://git.example.com/projects/web/repos/shop/commits/abc");
    expect(shortAddress("ssh://git@git.example.com:7999/a/shop.git")).toBe("git.example.com/a/shop");
  });

  test("never show a password", () => {
    expect(withoutPassword("https://me:secret@github.com/a/b.git")).toBe("https://me@github.com/a/b.git");
  });
});

describe("pushing a project", () => {
  let root = "";
  let there = "";
  let config = "";
  const { GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM } = process.env;

  // As on a computer where nobody told git their name.
  beforeAll(async () => {
    config = await mkdtemp(join(tmpdir(), "slate-git-config-"));
    await Bun.write(join(config, "config"), "[user]\n\tuseConfigOnly = true\n[maintenance]\n\tauto = false\n");
    Object.assign(process.env, { GIT_CONFIG_GLOBAL: join(config, "config"), GIT_CONFIG_NOSYSTEM: "1" });
  });
  afterAll(async () => {
    for (const [name, value] of Object.entries({ GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(config, { recursive: true, force: true });
  });

  const design = (fill: string, name = "Login"): string => `name "Shop"\n\nframe "${name}" 0 0 320 480 {\n  fill ${fill}\n}\n`;

  const ask = async <T = RemoteInfo & { error?: string }>(name: string, method = "GET", body?: unknown, action = "", address = "127.0.0.1"): Promise<T> => {
    const request = new Request(`http://localhost:5000/api/projects/${name}/remote${action}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    return (await (await handleRemoteRequest(request, { address, root }))!.json()) as T;
  };

  const workIn = (folder: string): void => {
    root = folder;
    there = join(root, ".there.git");
  };

  const start = async (folder: string): Promise<void> => {
    workIn(folder);
    await copyOf(there, async (parent) => {
      await git(parent, ["init", "-q", "--bare", "-b", "main", "empty.git"]);
      return join(parent, "empty.git");
    });
    for (const name of ["here", "other"]) await preparedProject(root, name);
  };

  /** Goes on where `here` has been pushed with a design in it. */
  const startPublished = async (): Promise<void> => {
    const own = root;
    await rm(own, { recursive: true, force: true });
    const publish = async (folder: string): Promise<string> => {
      await start(folder);
      await ask("here", "PUT", { url: there });
      await writeProjectFile(root, "here", "a.slate", design("#ffffff"));
      expect(await ask<Exchange>("here", "POST", undefined, "/push")).toMatchObject({ pushed: 2 });
      return folder;
    };
    await copyOf(own, publish, "published");
    workIn(own);
    await git(join(root, "here"), ["remote", "set-url", "origin", there]);
  };

  beforeEach(async () => start(await mkdtemp(join(tmpdir(), "slate-remote-"))));
  afterEach(() => rm(root, { recursive: true, force: true }));

  /** A second copy of the project, as somebody else has it. */
  const copyOfOthers = async (): Promise<string> => {
    const dir = join(root, "theirs");
    await git(root, ["clone", "-q", there, dir]);
    await ask("theirs", "PUT", { url: there, branch: "main" });
    return dir;
  };

  test("starts without a repository", async () => {
    expect(await ask("here")).toEqual({ url: null, suggested: null, branch: "main", autoPush: false, ahead: 0, behind: 0 });
    expect((await ask("here", "POST", undefined, "/push")).error).toContain("No repository");
  });

  test("sends every version once", async () => {
    expect(await ask("here", "PUT", { url: there, autoPush: true })).toMatchObject({ url: there, branch: "main", autoPush: true, ahead: 1 });
    await writeProjectFile(root, "here", "a.slate", design("#ffffff"));
    expect(await ask<Exchange>("here", "POST", undefined, "/push")).toMatchObject({ pushed: 2, pulled: 0, ahead: 0 });
    expect(await ask<Exchange>("here", "POST", undefined, "/push")).toMatchObject({ pushed: 0 });
    expect((await git(there, ["log", "--format=%s", "main"])).stdout.trim().split("\n")).toEqual(["Save a.slate", "Create workspace"]);
  });

  test("the workspace settings stay here", async () => {
    await startPublished();
    expect((await git(there, ["ls-tree", "--name-only", "main"])).stdout).not.toContain(".slate-workspace.json");
  });

  test("brings in what others pushed before pushing", async () => {
    await startPublished();
    await copyOfOthers();
    await writeProjectFile(root, "theirs", "b.slate", design("#000000", "Theirs"));
    expect(await ask<Exchange>("theirs", "POST", undefined, "/push")).toMatchObject({ pushed: 1 });
    await writeProjectFile(root, "here", "a.slate", design("#ff0000"));
    expect(await ask<Exchange>("here", "POST", undefined, "/push")).toMatchObject({ pulled: 1, pushed: 2, ahead: 0, behind: 0 });
    expect(await readProjectFile(root, "here", "b.slate")).toContain("Theirs");
    expect(await ask<Exchange>("theirs", "POST", undefined, "/pull")).toMatchObject({ pulled: 2, pushed: 0 });
    expect(await readProjectFile(root, "theirs", "a.slate")).toContain("#ff0000");
  });

  test("leaves the project alone when both changed the same place", async () => {
    await startPublished();
    await copyOfOthers();
    await writeProjectFile(root, "theirs", "a.slate", design("#000000"));
    await ask("theirs", "POST", undefined, "/push");
    await writeProjectFile(root, "here", "a.slate", design("#ff0000"));
    expect((await ask("here", "POST", undefined, "/push")).error).toContain("a.slate was changed here and there");
    expect(await readProjectFile(root, "here", "a.slate")).toBe(design("#ff0000"));
    expect((await git(join(root, "here"), ["status", "--porcelain"])).stdout).toBe("");
    expect(await writeProjectFile(root, "here", "a.slate", design("#00ff00"))).not.toBeNull();
  });

  test("does not mix with a branch that holds something else", async () => {
    await startPublished();
    await writeProjectFile(root, "other", "x.slate", design("#123456"));
    await ask("other", "PUT", { url: there });
    expect((await ask("other", "POST", undefined, "/push")).error).toContain("already holds something else");
    await ask("other", "PUT", { url: there, branch: "scratches/other" });
    expect(await ask<Exchange>("other", "POST", undefined, "/push")).toMatchObject({ branch: "scratches/other", pushed: 2 });
  });

  test("suggests the repository a project came from, on a branch of its own", async () => {
    await startPublished();
    await git(root, ["clone", "-q", there, join(root, "cloned")]);
    expect(await ask("cloned")).toMatchObject({ url: null, suggested: there, branch: "slate-designs" });
  });

  test("refuses what is no address, a password in it, and odd branches", async () => {
    for (const url of ["", "shop", "--upload-pack=x", "ext::sh -c x", "https://me:secret@github.com/a/b.git"])
      expect((await ask("here", "PUT", { url })).error).toBeTruthy();
    expect((await ask("here", "PUT", { url: there, branch: "--force" })).error).toContain("no name for a branch");
    expect(await ask("here")).toMatchObject({ url: null, suggested: null });
  });

  test("an address nobody answers at is not kept", async () => {
    expect((await ask("here", "PUT", { url: join(root, "nowhere.git") })).error).toBeTruthy();
    expect((await ask("here")).url).toBeNull();
  });

  test("a password in the address of an import stays hidden and in use", async () => {
    const dir = join(root, "here");
    await git(dir, ["remote", "add", "origin", "https://me:secret@example.com/a.git"]);
    expect((await ask("here")).suggested).toBe("https://me@example.com/a.git");
    expect(JSON.stringify(await ask("here", "PUT", { url: "https://me@example.com/a.git" }))).not.toContain("secret");
    expect((await git(dir, ["config", "remote.origin.url"])).stdout).toContain("secret");
  });

  test("is only for this machine", async () => {
    expect((await ask("here", "PUT", { url: there }, "", "192.168.0.7")).error).toContain("only be used from the machine");
  });

  test("forgets the repository", async () => {
    await ask("here", "PUT", { url: there });
    expect(await ask("here", "DELETE")).toMatchObject({ url: null, suggested: there });
    await expect(exchange(join(root, "here"), true)).rejects.toThrow("No repository");
  });

  test("a save can say what changed", async () => {
    await writeProjectFile(root, "here", "a.slate", design("#ffffff"), undefined, "Larger\n buttons ");
    expect((await projectHistory(root, "here"))[0].subject).toBe("Larger buttons");
  });
});
