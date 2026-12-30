import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { browseFolder, createProject, importFolderProject, importGitProject } from "../../workspace/create.ts";
import { connectCodebase, disconnectCodebase } from "../../workspace/codebase.ts";
import { handleProjectsRequest } from "../../server/project-server.ts";
import { listProjects, listSlateFiles, listTemplates, PROJECT_TEMPLATES, readProject, readProjectFile, sanitizeProjectName } from "../../workspace/files.ts";
import { repoNameFromUrl } from "../../src/shared/git-hosts.ts";
import { projectCommit, projectFileAt, projectHistory, restoreCommit } from "../../workspace/versions.ts";
import { setProjectFramework } from "../../workspace/settings.ts";
import { writeProjectFile } from "../../workspace/save.ts";
import { parseDesign } from "../../src/core/format/parse.ts";

// Most tests start git several times, which takes seconds on Windows.
setDefaultTimeout(180_000);

function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), "slate-projects-"));
}

function write(path: string, content = "x"): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, content);
}

describe("project names", () => {
  test("are sanitized into one safe path segment", () => {
    expect(sanitizeProjectName("My Project")).toBe("My-Project");
    expect(sanitizeProjectName("  ../evil/name  ")).toBe("evil-name");
    expect(sanitizeProjectName("a -- b")).toBe("a-b");
    expect(() => sanitizeProjectName("   ")).toThrow();
    expect(() => sanitizeProjectName("...")).toThrow();
  });

  test("repository URLs give a project name", () => {
    expect(repoNameFromUrl("https://github.com/Equinox-Software/factory.git")).toBe("factory");
    expect(repoNameFromUrl("https://example.com/team/shop/")).toBe("shop");
    expect(repoNameFromUrl("git@github.com:owner/repo.git")).toBe("repo");
  });
});

describe("project files", () => {
  test("only .slate files are listed, junk and hidden folders skipped", async () => {
    const dir = tempRoot();
    write(join(dir, "home.slate"));
    write(join(dir, "designs", "detail.slate"));
    write(join(dir, "node_modules", "dep", "big.slate"));
    write(join(dir, ".git", "x.slate"));
    write(join(dir, "readme.md"));

    const files = await listSlateFiles(dir);
    expect(files.map((file) => file.path)).toEqual(["designs/detail.slate", "home.slate"]);
    expect(files[0].name).toBe("detail.slate");
  });

  test("files are read and written inside the project only", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });

    await writeProjectFile(root, "demo", "nested/notes.txt", "hello");
    expect(await readProjectFile(root, "demo", "nested/notes.txt")).toBe("hello");

    await expect(readProjectFile(root, "demo", "../escape.txt")).rejects.toThrow(/outside/);
    await expect(writeProjectFile(root, "demo", "../escape.txt", "x")).rejects.toThrow(/outside/);
    await expect(readProjectFile(root, "../demo", "a.txt")).rejects.toThrow(/invalid project/);
  });
});

describe("creating and importing", () => {
  test("a blank project gets a starter design named after it", async () => {
    const root = tempRoot();
    const project = await createProject(root, { name: "My App" });
    expect(project.name).toBe("My-App");
    expect(project.files).toHaveLength(1);
    const text = await readProjectFile(root, "My-App", project.files[0].path);
    expect(text).toContain('name "My-App"');
    expect(text).toContain('frame "Home"');
  });

  test("a template project starts from the sample", async () => {
    const root = tempRoot();
    const project = await createProject(root, { name: "search", template: "search-form" });
    expect(project.files.map((file) => file.path)).toEqual(["search-form.slate"]);
    const text = await readProjectFile(root, "search", "search-form.slate");
    expect(text).toContain("jf-data");
  });

  test("starts a project from the egui template in the egui look", async () => {
    const root = tempRoot();
    expect((await createProject(root, { name: "tool", template: "egui-app" })).look).toBe("egui");
    expect((await createProject(root, { name: "plain" })).look).toBeNull();
  });

  test("an existing name is refused", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });
    await expect(createProject(root, { name: "demo" })).rejects.toThrow(/already exists/);
  });

  test("an unknown template falls back to the blank starter", async () => {
    const root = tempRoot();
    const project = await createProject(root, { name: "fallback", template: "does-not-exist" });
    expect(project.files.map((file) => file.path)).toEqual(["fallback.slate"]);
    expect(await readProjectFile(root, "fallback", "fallback.slate")).toContain('frame "Home"');
  });

  test("templates can be added in the workspace's .templates folder", async () => {
    const root = tempRoot();
    write(join(root, ".templates", "brand-kit.slate"), 'name "Brand kit"');
    const templates = await listTemplates(root);
    const custom = templates.find((template) => template.id === "custom:brand-kit");
    expect(custom?.label).toBe("Brand kit");

    const project = await createProject(root, { name: "branded", template: "custom:brand-kit" });
    expect(project.files.map((file) => file.path)).toEqual(["brand-kit.slate"]);
    expect(await readProjectFile(root, "branded", "brand-kit.slate")).toContain('name "Brand kit"');
    // The template folder is not a project itself.
    expect((await listProjects(root)).map((entry) => entry.name)).toEqual(["branded"]);
  });

  test("every built-in template file exists and parses", async () => {
    for (const template of PROJECT_TEMPLATES) {
      if (!template.source) continue;
      expect(await Bun.file(template.source).exists()).toBe(true);
      expect(() => parseDesign("x")).toThrow();
      const text = await Bun.file(template.source).text();
      expect(() => parseDesign(text)).not.toThrow();
    }
  });

  test("a local folder is copied without junk directories", async () => {
    const root = tempRoot();
    const source = tempRoot();
    write(join(source, "app.slate"), 'name "App"');
    write(join(source, "screens", "home.slate"), 'name "Home"');
    write(join(source, "node_modules", "pkg", "x.slate"));
    write(join(source, ".git", "HEAD"));

    const project = await importFolderProject(root, { path: source });
    expect(project.name.startsWith("slate-projects-")).toBe(true);
    expect(project.files.map((file) => file.path)).toEqual(["app.slate", "screens/home.slate"]);

    const named = await importFolderProject(root, { path: source, name: "named" });
    expect(named.name).toBe("named");

    // An imported workspace can be seeded with a template design too.
    const seeded = await importFolderProject(root, { path: source, name: "seeded", template: "moonbox" });
    expect(seeded.files.map((file) => file.path)).toContain("moonbox.slate");
  });

  test("a git URL clones into a project", async () => {
    const repo = tempRoot();
    const git = (...args: string[]): void => {
      const proc = Bun.spawnSync(["git", ...args], { windowsHide: true, env: process.env, cwd: repo, stdout: "pipe", stderr: "pipe" });
      if (proc.exitCode !== 0) throw new Error(proc.stderr.toString());
    };
    git("init", "-q");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    write(join(repo, "design.slate"), 'name "Cloned"');
    git("add", ".");
    git("commit", "-q", "-m", "init");

    const root = tempRoot();
    const project = await importGitProject(root, { url: repo, name: "cloned" });
    expect(project.name).toBe("cloned");
    expect(project.files.map((file) => file.path)).toEqual(["design.slate"]);

    // Without a name the folder is named after the URL's last segment.
    const again = await importGitProject(root, { url: repo });
    expect(again.name).toBe(basename(repo));
  });

  test("a failed clone leaves nothing behind", async () => {
    const root = tempRoot();
    await expect(importGitProject(root, { url: join(tempRoot(), "missing"), name: "broken" })).rejects.toThrow(/git clone failed/);
    expect(await listProjects(root)).toEqual([]);
  });

  test("projects are listed sorted with their files", async () => {
    const root = tempRoot();
    await createProject(root, { name: "beta" });
    await createProject(root, { name: "alpha" });
    const projects = await listProjects(root);
    expect(projects.map((project) => project.name)).toEqual(["alpha", "beta"]);
    expect((await readProject(root, "alpha")).files).toHaveLength(1);
  });
});

describe("folder browsing", () => {
  test("lists subfolders with their parent", async () => {
    const dir = tempRoot();
    mkdirSync(join(dir, "one"));
    mkdirSync(join(dir, "two"));
    const result = await browseFolder(dir);
    expect(result.path).toBe(dir);
    expect(result.dirs.map((entry) => entry.name)).toEqual(["one", "two"]);
    expect(result.parent).toBe(tmpdir());
  });
});

describe("workspace versioning", () => {
  test("creating and saving a workspace leaves a git history", async () => {
    const root = tempRoot();
    await createProject(root, { name: "versioned" });
    const created = await projectHistory(root, "versioned");
    expect(created).toHaveLength(1);
    expect(created[0].subject).toBe("Create workspace");

    await writeProjectFile(root, "versioned", "versioned.slate", 'name "Second"');
    const history = await projectHistory(root, "versioned");
    expect(history).toHaveLength(2);
    expect(history[0].subject).toBe("Save versioned.slate");
    expect(history[0].short).toHaveLength(7);
    expect(history[0].author).toBeTruthy();
  });

  test("a version shows its patch and can be restored", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });
    await writeProjectFile(root, "demo", "demo.slate", 'name "Changed"');

    const history = await projectHistory(root, "demo");
    const detail = await projectCommit(root, "demo", history[0].hash);
    expect(detail.entry.subject).toBe("Save demo.slate");
    expect(detail.patch).toContain('name "Changed"');
    expect(detail.files).toEqual([{ path: "demo.slate", additions: 1, deletions: 11 }]);
    expect(detail.patch.trimStart()).toStartWith("diff --git");

    const first = history.at(-1)!;
    await restoreCommit(root, "demo", first.hash);
    expect(await readProjectFile(root, "demo", "demo.slate")).toContain('name "demo"');
    const after = await projectHistory(root, "demo");
    expect(after).toHaveLength(3);
    expect(after[0].subject).toStartWith("Restore ");
  });

  test("unknown commits are refused", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });
    await expect(projectCommit(root, "demo", "not-a-hash")).rejects.toThrow(/is not a commit/);
    await expect(projectCommit(root, "demo", "deadbeef")).rejects.toThrow(/no commit/);
    await expect(restoreCommit(root, "demo", "deadbeef")).rejects.toThrow(/no commit/);
    await expect(projectFileAt(root, "demo", "deadbeef", "demo.slate")).rejects.toThrow(/no commit/);
    const [{ hash }] = await projectHistory(root, "demo");
    await expect(projectFileAt(root, "demo", hash, "other.slate")).rejects.toThrow(/did not exist/);
    expect(await projectFileAt(root, "demo", hash, "demo.slate")).toContain('name "demo"');
  });

  test("a save without a change does not end a merge somebody has begun", async () => {
    const root = tempRoot();
    const { path: dir } = await createProject(root, { name: "demo" });
    const [{ hash }] = await projectHistory(root, "demo");
    await Bun.write(join(dir, ".git", "MERGE_HEAD"), `${hash}\n`);
    expect(await writeProjectFile(root, "demo", "demo.slate", await readProjectFile(root, "demo", "demo.slate"))).toBeNull();
    expect(await Bun.file(join(dir, ".git", "MERGE_HEAD")).exists()).toBe(true);
  });

  test("the versioning data and workspace settings are not design files", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });
    await expect(readProjectFile(root, "demo", ".git/config")).rejects.toThrow(/not a design file/);
    await expect(writeProjectFile(root, "demo", ".slate-workspace.json", "{}")).rejects.toThrow(/managed/);
  });
});

describe("project settings", () => {
  test("remembers the framework and refuses an unknown one", async () => {
    const root = tempRoot();
    await createProject(root, { name: "ui" });
    expect((await readProject(root, "ui")).framework).toBeNull();

    const updated = await setProjectFramework(root, "ui", "daisyui");
    expect(updated.framework).toBe("daisyui");
    expect((await readProject(root, "ui")).framework).toBe("daisyui");
    expect((await listProjects(root))[0].framework).toBe("daisyui");
    await expect(setProjectFramework(root, "ui", "vue" as never)).rejects.toThrow(/unknown framework/);
  });

  test("the framework is workspace settings, not a versioned UI change", async () => {
    const root = tempRoot();
    await createProject(root, { name: "api" });
    const before = await projectHistory(root, "api");
    await setProjectFramework(root, "api", "egui");
    expect(await projectHistory(root, "api")).toHaveLength(before.length);
  });
});

describe("codebase connection", () => {
  test("connects, lists and disconnects a codebase", async () => {
    const root = tempRoot();
    const codebase = tempRoot();
    await createProject(root, { name: "ui" });

    const connected = await connectCodebase(root, "ui", codebase);
    expect(connected.codebase).toMatchObject({ path: codebase, exists: true });
    // The link is workspace settings, not a versioned UI change.
    expect(await projectHistory(root, "ui")).toHaveLength(1);

    const listed = await listProjects(root);
    expect(listed[0].codebase?.path).toBe(codebase);

    const disconnected = await disconnectCodebase(root, "ui");
    expect(disconnected.codebase).toBeNull();
    expect((await listProjects(root))[0].codebase).toBeNull();
  });

  test("a missing folder is refused", async () => {
    const root = tempRoot();
    await createProject(root, { name: "ui" });
    await expect(connectCodebase(root, "ui", join(root, "nope"))).rejects.toThrow(/not a folder/);
    await expect(connectCodebase(root, "ui", "  ")).rejects.toThrow(/required/);
    await expect(disconnectCodebase(root, "ui")).rejects.toThrow(/no connected codebase/);
  });
});

describe("the HTTP API", () => {
  const call = (root: string, path: string, init: RequestInit = {}): Promise<Response> =>
    handleProjectsRequest(new Request(`http://localhost:4477${path}`, init), root).then((response) => {
      if (!response) throw new Error(`no response for ${path}`);
      return response;
    });

  test("lists the workspace and creates a project", async () => {
    const root = tempRoot();
    const listed = (await (await call(root, "/api/projects")).json()) as { root: string; templates: unknown[]; projects: unknown[] };
    expect(listed.root).toBe(root);
    expect(listed.templates.length).toBeGreaterThan(1);
    expect(listed.projects).toEqual([]);

    const created = await call(root, "/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "wizard", template: "blank" }),
    });
    expect(created.status).toBe(201);
    const project = (await created.json()) as { name: string; files: Array<{ path: string }> };
    expect(project.name).toBe("wizard");

    const file = await call(root, `/api/projects/wizard/file?path=${encodeURIComponent(project.files[0].path)}`);
    expect(await file.text()).toContain('name "wizard"');
  });

  test("lists templates grouped by use case", async () => {
    const root = tempRoot();
    const listed = (await (await call(root, "/api/projects")).json()) as { templates: Array<{ id: string; category?: string }> };
    expect(listed.templates.find((entry) => entry.id === "dashboard")?.category).toBe("dashboard");
    expect(listed.templates.find((entry) => entry.id === "settings-page")?.category).toBe("settings");
    expect(listed.templates.find((entry) => entry.id === "shop-flow")?.category).toBe("mobile");
    expect(listed.templates.find((entry) => entry.id === "blank")?.category).toBe("starter");
  });

  test("saves a file and refuses escapes", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });

    const saved = await call(root, "/api/projects/demo/file?path=screen.slate", { method: "PUT", body: 'name "Screen"' });
    expect(saved.status).toBe(200);
    const savedBody = (await saved.json()) as { version?: { short: string } | null };
    expect(savedBody.version?.short).toHaveLength(7);
    expect(await readProjectFile(root, "demo", "screen.slate")).toBe('name "Screen"');

    const escaped = await call(root, "/api/projects/demo/file?path=..%2Foutside.slate", { method: "PUT", body: "nope" });
    expect(escaped.status).toBe(400);
  });

  test("serves the workspace history and codebase over the API", async () => {
    const root = tempRoot();
    await createProject(root, { name: "api" });
    await writeProjectFile(root, "api", "api.slate", 'name "Api"');

    const history = (await (await call(root, "/api/projects/api/history")).json()) as { entries: Array<{ hash: string; subject: string }> };
    expect(history.entries[0].subject).toBe("Save api.slate");

    const detail = (await (await call(root, `/api/projects/api/history/${history.entries[0].hash}`)).json()) as { patch: string };
    expect(detail.patch).toContain('name "Api"');

    const restored = await call(root, `/api/projects/api/history/${history.entries[1].hash}/restore`, { method: "POST" });
    expect(restored.status).toBe(200);
    expect(await readProjectFile(root, "api", "api.slate")).toContain('name "api"');

    const codebase = tempRoot();
    const connected = await call(root, "/api/projects/api/codebase", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: codebase }),
    });
    expect(((await connected.json()) as { codebase: { path: string } }).codebase.path).toBe(codebase);

    const disconnected = await call(root, "/api/projects/api/codebase", { method: "DELETE" });
    expect(((await disconnected.json()) as { codebase: null }).codebase).toBeNull();
  });

  test("saves the project framework over the API", async () => {
    const root = tempRoot();
    await createProject(root, { name: "api" });
    const response = await call(root, "/api/projects/api/framework", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ framework: "egui" }),
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { framework: string }).framework).toBe("egui");

    const bad = await call(root, "/api/projects/api/framework", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ framework: "angular" }),
    });
    expect(bad.status).toBe(400);
  });

  test("imports a local folder over the API", async () => {
    const root = tempRoot();
    const source = tempRoot();
    write(join(source, "one.slate"), 'name "One"');
    const response = await call(root, "/api/projects/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "folder", path: source, name: "imported" }),
    });
    expect(response.status).toBe(201);
    expect(((await response.json()) as { name: string }).name).toBe("imported");
  });

  test("cross-origin writes are refused", async () => {
    const root = tempRoot();
    const response = await call(root, "/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ name: "nope" }),
    });
    expect(response.status).toBe(403);
    expect(await listProjects(root)).toEqual([]);
  });

  test("unrelated paths fall through to the static server", async () => {
    expect(await handleProjectsRequest(new Request("http://localhost:4477/index.html"), tempRoot())).toBeNull();
  });
});
