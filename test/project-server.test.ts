import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  browseFolder,
  createProject,
  handleProjectsRequest,
  importFolderProject,
  importGitProject,
  listProjects,
  listSlateFiles,
  readProject,
  readProjectFile,
  repoNameFromUrl,
  sanitizeProjectName,
  writeProjectFile,
} from "../project-server.ts";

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

  test("an existing name is refused", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });
    await expect(createProject(root, { name: "demo" })).rejects.toThrow(/already exists/);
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
  });

  test("a git URL clones into a project", async () => {
    const repo = tempRoot();
    const git = (...args: string[]): void => {
      const proc = Bun.spawnSync(["git", ...args], { cwd: repo, stdout: "pipe", stderr: "pipe" });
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
    expect(again.name).toBe(repo.split("/").pop()!);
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

  test("saves a file and refuses escapes", async () => {
    const root = tempRoot();
    await createProject(root, { name: "demo" });

    const saved = await call(root, "/api/projects/demo/file?path=screen.slate", { method: "PUT", body: 'name "Screen"' });
    expect(saved.status).toBe(200);
    expect(await readProjectFile(root, "demo", "screen.slate")).toBe('name "Screen"');

    const escaped = await call(root, "/api/projects/demo/file?path=..%2Foutside.slate", { method: "PUT", body: "nope" });
    expect(escaped.status).toBe(400);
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
