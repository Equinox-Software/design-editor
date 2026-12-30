import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { projectsRoot, sharedProjectsRoot } from "../../workspace/paths.ts";
import { moveProjects } from "../../workspace/projects/move-projects.ts";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "slate-move-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("the projects folder", () => {
  test("is C:/dev/slate on Windows unless SLATE_PROJECTS names another", () => {
    expect(projectsRoot({}, "win32")).toBe(resolve("C:/dev/slate"));
    expect(projectsRoot({}, "linux")).toBe(sharedProjectsRoot());
    expect(projectsRoot({ SLATE_PROJECTS: dir }, "win32")).toBe(dir);
  });

  test("projects move along with all their files", async () => {
    const from = join(dir, "old");
    const to = join(dir, "new", "slate");
    await Bun.write(join(from, "shop", "home.slate"), 'name "Home"');
    expect(await moveProjects(from, to)).toBe(true);
    expect(await Bun.file(join(to, "shop", "home.slate")).text()).toBe('name "Home"');
    expect(await moveProjects(from, to)).toBe(false);
  });

  test("an existing folder is never touched", async () => {
    const from = join(dir, "old");
    const to = join(dir, "new");
    await Bun.write(join(from, "shop", "home.slate"), "old");
    await mkdir(to);
    expect(await moveProjects(from, to)).toBe(false);
    expect(await Bun.file(join(from, "shop", "home.slate")).text()).toBe("old");
  });
});
