// The Projects API behind the editor's project wizard: a project is a folder
// under a workspace root holding one or more .slate designs (plus whatever
// else came with an imported repo). This module owns the filesystem; the
// request handler maps it onto /api/projects and /api/fs routes.
//
// Every path a request can name is resolved inside the workspace or inside a
// project folder, so a crafted request can never read or write outside it.

import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";

export interface ProjectFile {
  /** Path relative to the project folder, forward slashes. */
  path: string;
  name: string;
  size: number;
  modified: number;
}

export interface ProjectInfo {
  name: string;
  path: string;
  files: ProjectFile[];
}

export interface ProjectTemplate {
  id: string;
  label: string;
  /** Sample .slate copied into the new project, or null for the blank starter. */
  sample: string | null;
}

export const SAMPLES_DIR = resolve(import.meta.dir, "samples");

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: "blank", label: "Blank design", sample: null },
  { id: "moonbox", label: "Moonbox player", sample: "moonbox.slate" },
  { id: "search-form", label: "MUI search form", sample: "search-form.slate" },
  { id: "shop-flow", label: "Shop flow", sample: "shop-flow.slate" },
  { id: "icon-sheet", label: "Icon sheet", sample: "icons.slate" },
  { id: "reisetipps", label: "Reisetipps guide", sample: "reisetipps.slate" },
];

/** Directories never worth importing, listing or searching. */
export const SKIP_DIRS = new Set([".git", "node_modules", ".venv", "venv", "dist", "build", ".next", "target", "__pycache__"]);

export function expandHome(path: string): string {
  const trimmed = path.trim();
  if (trimmed === "~") return homedir();
  return trimmed.startsWith("~/") ? join(homedir(), trimmed.slice(2)) : trimmed;
}

/** Where projects live unless SLATE_PROJECTS points somewhere else. */
export function projectsRoot(env: Record<string, string | undefined> = process.env): string {
  const configured = env.SLATE_PROJECTS?.trim();
  return resolve(configured ? expandHome(configured) : join(homedir(), ".local/share/slate/projects"));
}

/** A folder name for a project: no separators, no leading dots or dashes. */
export function sanitizeProjectName(raw: string): string {
  const name = raw
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "");
  if (!name) throw new Error("a project needs a name");
  return name;
}

/** The name of a repository URL: the last path (or ssh) segment without .git. */
export function repoNameFromUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  const segment = trimmed.split(/[/:]/).filter(Boolean).pop() ?? "";
  return segment.replace(/\.git$/i, "");
}

/** A single path segment, safe to join onto the workspace root. */
function segment(name: string): string {
  if (!name || name === "." || name === ".." || /[/\\\0]/.test(name)) throw new Error(`invalid project name "${name}"`);
  return name;
}

function projectDir(root: string, name: string): string {
  return join(resolve(root), segment(name));
}

/** Resolves a project-relative path, refusing anything that escapes it. */
function insideProject(dir: string, relative: string): string {
  const full = resolve(dir, relative);
  if (full !== dir && !full.startsWith(dir + sep)) throw new Error(`"${relative}" is outside the project`);
  return full;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** Every .slate file under a project, skipping hidden and junk directories. */
export async function listSlateFiles(dir: string): Promise<ProjectFile[]> {
  const files: ProjectFile[] = [];
  const glob = new Bun.Glob("**/*.slate");
  for await (const rel of glob.scan({ cwd: dir, onlyFiles: true })) {
    const parts = rel.split("/");
    if (parts.some((part) => part.startsWith(".") || SKIP_DIRS.has(part))) continue;
    const info = await stat(join(dir, rel));
    files.push({ path: rel, name: basename(rel), size: info.size, modified: info.mtimeMs });
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export async function listProjects(root: string = projectsRoot()): Promise<ProjectInfo[]> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const projects: ProjectInfo[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const dir = join(root, entry.name);
    projects.push({ name: entry.name, path: dir, files: await listSlateFiles(dir) });
  }
  return projects.sort((a, b) => a.name.localeCompare(b.name));
}

export async function readProject(root: string, name: string): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  return { name, path: dir, files: await listSlateFiles(dir) };
}

export async function readProjectFile(root: string, name: string, relative: string): Promise<string> {
  const file = insideProject(projectDir(root, name), relative);
  const handle = Bun.file(file);
  if (!(await handle.exists())) throw new Error(`no file "${relative}" in ${name}`);
  return await handle.text();
}

export async function writeProjectFile(root: string, name: string, relative: string, content: string): Promise<void> {
  const file = insideProject(projectDir(root, name), relative);
  if (file === projectDir(root, name)) throw new Error("a file path is required");
  await mkdir(dirname(file), { recursive: true });
  await Bun.write(file, content);
}

/** The blank starter: one empty screen named after the project. */
export function starterDesign(name: string): string {
  return `name "${name}"

frame "Home" 80 80 640 420 {
  fill #FFFFFF
  radius 16

  text "Start designing" 32 32 320 30 {
    size 20 600
    color #1b1b1a
  }
}
`;
}

export async function createProject(root: string, input: { name: string; template?: string }): Promise<ProjectInfo> {
  const name = sanitizeProjectName(input.name);
  const dir = projectDir(root, name);
  if (await exists(dir)) throw new Error(`"${name}" already exists`);
  const template = PROJECT_TEMPLATES.find((entry) => entry.id === (input.template ?? "blank")) ?? PROJECT_TEMPLATES[0];
  await mkdir(dir, { recursive: true });

  if (template.sample) {
    const sample = Bun.file(join(SAMPLES_DIR, template.sample));
    if (await sample.exists()) {
      await Bun.write(join(dir, template.sample), sample);
    } else {
      await Bun.write(join(dir, `${name}.slate`), starterDesign(name));
    }
  } else {
    await Bun.write(join(dir, `${name}.slate`), starterDesign(name));
  }
  return readProject(root, name);
}

export interface GitImport {
  url: string;
  /** Folder name; the repository's name by default. */
  name?: string;
}

/**
 * Clones a repository into the workspace as a project. A shallow clone keeps
 * an import fast - the editor only needs the working tree.
 */
export async function importGitProject(root: string, input: GitImport): Promise<ProjectInfo> {
  const url = input.url.trim();
  if (!url) throw new Error("a repository URL is required");
  if (url.startsWith("-")) throw new Error(`"${url}" is not a repository URL`);
  const name = sanitizeProjectName(input.name?.trim() || repoNameFromUrl(url));
  const dir = projectDir(root, name);
  if (await exists(dir)) throw new Error(`"${name}" already exists - choose another name`);

  await mkdir(root, { recursive: true });
  const proc = Bun.spawn(["git", "clone", "--depth", "1", "--", url, dir], { stdout: "pipe", stderr: "pipe" });
  const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  if (exitCode !== 0) {
    // The directory did not exist before, so everything in it is ours to undo.
    await rm(dir, { recursive: true, force: true });
    throw new Error(`git clone failed: ${stderr.trim().split("\n").slice(-3).join(" ") || `exit ${exitCode}`}`);
  }
  return readProject(root, name);
}

export interface FolderImport {
  path: string;
  /** Folder name; the source folder's name by default. */
  name?: string;
}

/** Copies a local folder into the workspace as a project (junk excluded). */
export async function importFolderProject(root: string, input: FolderImport): Promise<ProjectInfo> {
  const source = resolve(expandHome(input.path));
  const info = await stat(source).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`"${input.path}" is not a folder`);
  const name = sanitizeProjectName(input.name?.trim() || basename(source));
  const dir = projectDir(root, name);
  if (await exists(dir)) throw new Error(`"${name}" already exists - choose another name`);

  await mkdir(root, { recursive: true });
  await cp(source, dir, {
    recursive: true,
    filter: (from) => {
      const base = basename(from);
      return !SKIP_DIRS.has(base) && base !== ".DS_Store";
    },
  });
  return readProject(root, name);
}

export interface BrowseResult {
  path: string;
  parent: string | null;
  dirs: Array<{ name: string; path: string }>;
}

/** A folder listing for the wizard's local-folder picker. */
export async function browseFolder(rawPath: string): Promise<BrowseResult> {
  const target = resolve(expandHome(rawPath) || homedir());
  const entries = await readdir(target, { withFileTypes: true });
  const dirs = entries
    .filter((entry) => entry.isDirectory() && !SKIP_DIRS.has(entry.name))
    .map((entry) => ({ name: entry.name, path: join(target, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { path: target, parent: target === "/" ? null : dirname(target), dirs };
}

// ------------------------------------------------------------------ requests

/** Browsers send Origin on cross-site writes; only our own page may write. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // curl, tests, native clients
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const value = (await request.json()) as unknown;
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const WORKSPACE = /^\/api\/projects(?:\/([^/]+)\/file)?$/;

/**
 * Handles the project routes; returns null when the path is not ours:
 *   GET  /api/projects                 workspace, templates and projects
 *   POST /api/projects                create from a template
 *   POST /api/projects/import         clone a git repo or copy a local folder
 *   GET  /api/projects/<name>/file     read one file (?path=relative)
 *   PUT  /api/projects/<name>/file     write one file (?path=relative)
 *   GET  /api/fs/browse               list folders for the folder picker (?path=)
 */
export async function handleProjectsRequest(request: Request, root: string = projectsRoot()): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith("/api/projects") && path !== "/api/fs/browse") return null;

  try {
    if (!["GET", "HEAD"].includes(request.method) && !sameOrigin(request)) {
      return Response.json({ error: "cross-origin writes are not allowed" }, { status: 403 });
    }

    if (path === "/api/fs/browse" && request.method === "GET") {
      return Response.json(await browseFolder(url.searchParams.get("path") ?? ""));
    }

    if (path === "/api/projects" && request.method === "GET") {
      return Response.json({
        root: resolve(root),
        templates: PROJECT_TEMPLATES.map(({ id, label }) => ({ id, label })),
        projects: await listProjects(root),
      });
    }

    if (path === "/api/projects" && request.method === "POST") {
      const body = await jsonBody(request);
      const project = await createProject(root, { name: String(body.name ?? ""), template: body.template === undefined ? undefined : String(body.template) });
      return Response.json(project, { status: 201 });
    }

    if (path === "/api/projects/import" && request.method === "POST") {
      const body = await jsonBody(request);
      const name = typeof body.name === "string" && body.name.trim() ? body.name : undefined;
      const project =
        body.kind === "git"
          ? await importGitProject(root, { url: String(body.url ?? ""), name })
          : body.kind === "folder"
            ? await importFolderProject(root, { path: String(body.path ?? ""), name })
            : (() => {
                throw new Error('import kind must be "git" or "folder"');
              })();
      return Response.json(project, { status: 201 });
    }

    const match = path.match(WORKSPACE);
    if (match && match[1] && url.searchParams.get("path")) {
      const name = decodeURIComponent(match[1]);
      const relative = url.searchParams.get("path") ?? "";
      if (request.method === "GET") {
        return new Response(await readProjectFile(root, name, relative), {
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      if (request.method === "PUT") {
        await writeProjectFile(root, name, relative, await request.text());
        return Response.json({ saved: true, project: name, path: relative });
      }
    }

    return new Response("Not found", { status: 404 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
