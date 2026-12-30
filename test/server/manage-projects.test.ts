import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { handleProjectsRequest } from "../../server/project-server.ts";
import { createProject } from "../../workspace/projects/create.ts";
import { addBlankDesign, addDesigns, copyDesign, designPath, removeDesign, renameDesign } from "../../workspace/projects/designs.ts";
import { importDesigns } from "../../workspace/projects/import.ts";
import { removeProject, renameProject } from "../../workspace/projects/manage.ts";
import { listProjects, readProject, readProjectFile } from "../../workspace/projects/projects.ts";
import { projectHistory, restoreCommit } from "../../workspace/versions/history.ts";
import { preparedProject } from "./prepared.ts";

setDefaultTimeout(180_000);

const tempRoot = (): string => mkdtempSync(join(tmpdir(), "slate-manage-"));
const paths = async (root: string, name: string): Promise<string[]> => (await readProject(root, name)).files.map((file) => file.path);

describe("design paths", () => {
  test("keep folders and drop what a file name cannot have", () => {
    expect(designPath("Login")).toBe("Login.slate");
    expect(designPath(" shop\\cart.SLATE ")).toBe("shop/cart.slate");
    expect(designPath("a: b?")).toBe("a- b-.slate");
    expect(designPath("../../etc/passwd")).toBe("etc/passwd.slate");
    expect(() => designPath(" .. / ")).toThrow("needs a name");
  });
});

describe("designs of a project", () => {
  test("are added, renamed, copied and removed, each as a version", async () => {
    const root = tempRoot();
    await preparedProject(root, "app");
    expect(await addBlankDesign(root, "app", 'The "cart"')).toEqual(["The -cart-.slate"]);
    expect(await addDesigns(root, "app", [{ path: "app.slate", text: 'name "Other"' }])).toEqual(["app-2.slate"]);
    expect(await readProjectFile(root, "app", "app.slate")).toContain('name "app"');

    expect(await renameDesign(root, "app", "app-2.slate", "screens/other")).toBe("screens/other.slate");
    expect(await copyDesign(root, "app", "screens/other.slate")).toBe("screens/other-copy.slate");
    await removeDesign(root, "app", "screens/other.slate");
    expect((await paths(root, "app")).sort()).toEqual(["The -cart-.slate", "app.slate", "screens/other-copy.slate"]);

    const [latest, before] = await projectHistory(root, "app");
    expect(latest.subject).toBe("Delete screens/other.slate");
    await restoreCommit(root, "app", before.hash);
    expect(await readProjectFile(root, "app", "screens/other.slate")).toBe('name "Other"');
  });

  test("a rename never replaces another design, and only designs can be changed", async () => {
    const root = tempRoot();
    await preparedProject(root, "app");
    await addDesigns(root, "app", [{ path: "two", text: 'name "Two"' }]);
    await expect(renameDesign(root, "app", "two.slate", "app")).rejects.toThrow("already exists");
    await expect(renameDesign(root, "app", "missing.slate", "x")).rejects.toThrow('no design "missing.slate"');
    await expect(removeDesign(root, "app", "../other/app.slate")).rejects.toThrow();
    await expect(removeDesign(root, "app", ".slate-workspace.json")).rejects.toThrow("managed by the workspace");
    expect(await renameDesign(root, "app", "two.slate", "Two")).toBe("Two.slate");
    expect(await paths(root, "app")).toContain("Two.slate");
  });
});

describe("projects", () => {
  test("can be made of files", async () => {
    const root = tempRoot();
    const project = await importDesigns(root, {
      name: "from files",
      designs: [
        { path: "a.slate", text: 'name "A"' },
        { path: "b.slate", text: 'name "B"' },
      ],
    });
    expect([project.name, project.files.length]).toEqual(["from-files", 2]);
    await expect(importDesigns(root, { name: "from files", designs: [] })).rejects.toThrow("already exists");
    await expect(importDesigns(root, { name: "bad", designs: [{ path: "..", text: "" }] })).rejects.toThrow("needs a name");
    expect(existsSync(join(root, "bad"))).toBe(false);
  });

  test("are renamed with their versions and settings", async () => {
    const root = tempRoot();
    await createProject(root, { name: "old", template: "egui-app" });
    await preparedProject(root, "taken");
    await expect(renameProject(root, "old", "taken")).rejects.toThrow("already exists");
    const renamed = await renameProject(root, "old", "New name");
    expect([renamed.name, renamed.look]).toEqual(["New-name", "egui"]);
    expect((await projectHistory(root, "New-name"))[0].subject).toBe("Create workspace");
    expect((await listProjects(root)).map(({ name }) => name).sort()).toEqual(["New-name", "taken"]);
  });

  test("go to the trash, where nothing is replaced", async () => {
    const root = tempRoot();
    for (const expected of ["app", "app-2"]) {
      await preparedProject(root, "app");
      const trash = await removeProject(root, "app");
      expect(basename(trash)).toBe(expected);
      expect(existsSync(join(trash, "app.slate"))).toBe(true);
    }
    expect(await listProjects(root)).toEqual([]);
    await expect(removeProject(root, "..")).rejects.toThrow("invalid project name");
    await expect(removeProject(root, ".")).rejects.toThrow("invalid project name");
  });
});

test("the HTTP API manages designs and projects", async () => {
  const root = tempRoot();
  await preparedProject(root, "app");
  const call = async (method: string, path: string, body?: unknown): Promise<{ status: number; answer: Record<string, unknown> }> => {
    const request = new Request(`http://localhost${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const response = (await handleProjectsRequest(request, root))!;
    return { status: response.status, answer: (await response.json()) as Record<string, unknown> };
  };
  expect((await call("POST", "/api/projects/app/files", { name: "Second" })).answer).toEqual({ paths: ["Second.slate"] });
  expect((await call("POST", "/api/projects/app/files", { designs: [{ path: "x" }] })).status).toBe(400);
  expect((await call("PUT", "/api/projects/app/file/name?path=Second.slate", { path: "Third" })).answer).toEqual({ path: "Third.slate" });
  expect((await call("POST", "/api/projects/app/file/copy?path=Third.slate")).answer).toEqual({ path: "Third-copy.slate" });
  expect((await call("DELETE", "/api/projects/app/file?path=Third.slate")).status).toBe(200);
  expect((await call("PUT", "/api/projects/app/name", { name: "shop" })).answer.name).toBe("shop");
  expect((await call("POST", "/api/projects/import", { kind: "files", name: "dropped", designs: [{ path: "a", text: 'name "A"' }] })).status).toBe(201);
  expect((await call("DELETE", "/api/projects/shop")).status).toBe(200);
  expect((await listProjects(root)).map(({ name }) => name)).toEqual(["dropped"]);
});
