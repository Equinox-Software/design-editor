// Projects on disk: a project is a folder of .slate files with its settings beside them.

import { readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { embeddedText } from "./assets.ts";
import { type Framework, isFramework } from "../src/core/components.ts";
import { isLook, type Look } from "../src/core/looks.ts";

export interface ProjectFile {
  /** Path relative to the project folder, forward slashes. */
  path: string;
  name: string;
  size: number;
  modified: number;
}

export interface CodebaseInfo {
  /** Absolute path of the connected codebase on this machine. */
  path: string;
  name: string;
  connectedAt: string;
  /** Whether the path still exists (computed on read, never stored). */
  exists: boolean;
}

export interface ProjectInfo {
  name: string;
  path: string;
  files: ProjectFile[];
  codebase: CodebaseInfo | null;
  /** Address of the running web app the workspace belongs to. */
  liveUrl: string | null;
  /** Component framework selected in the project settings; null until chosen. */
  framework: Framework | null;
  /** UI library its designs are shown in the look of. */
  look: Look | null;
  tracking: string[];
}

export interface ProjectTemplate {
  id: string;
  label: string;
  description: string;
  /** Use case grouping in the template gallery. */
  category: string;
  /** Absolute .slate file to start from, or null for the blank starter. */
  source: string | null;
  /** The look a project made from it starts with. */
  look?: Look;
}

export const SAMPLES_DIR = resolve(import.meta.dir, "../samples");

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: "blank", label: "Blank design", description: "An empty Home screen to start from.", category: "starter", source: null },
  {
    id: "moonbox",
    label: "Moonbox player",
    description: "A music player with cover art and a progress bar.",
    category: "mobile",
    source: join(SAMPLES_DIR, "moonbox.slate"),
  },
  {
    id: "shop-flow",
    label: "Shop flow",
    description: "Login, catalog and cart as linked screens.",
    category: "mobile",
    source: join(SAMPLES_DIR, "shop-flow.slate"),
  },
  {
    id: "reisetipps",
    label: "Reisetipps guide",
    description: "A travel guide layout with cards and images.",
    category: "mobile",
    source: join(SAMPLES_DIR, "reisetipps.slate"),
  },
  {
    id: "dashboard",
    label: "Operations dashboard",
    description: "Sidebar, summary cards, a chart and recent orders.",
    category: "dashboard",
    source: join(SAMPLES_DIR, "dashboard.slate"),
  },
  {
    id: "settings-page",
    label: "Account settings",
    description: "Profile fields, notification switches and a settings nav.",
    category: "settings",
    source: join(SAMPLES_DIR, "settings-page.slate"),
  },
  {
    id: "search-form",
    label: "MUI search form",
    description: "A JSONForms search form with MUI controls.",
    category: "form",
    source: join(SAMPLES_DIR, "search-form.slate"),
  },
  {
    id: "egui-app",
    label: "Rust egui app",
    description: "A desktop app window: top bar, sidebar and a page - ready for the Rust tab.",
    category: "desktop",
    source: join(SAMPLES_DIR, "egui-app.slate"),
    look: "egui",
  },
  {
    id: "icon-sheet",
    label: "Icon sheet",
    description: "A sheet of icon layers to browse the catalogs.",
    category: "reference",
    source: join(SAMPLES_DIR, "icons.slate"),
  },
];

/** Directories never worth importing, listing or searching. */
export const SKIP_DIRS = new Set([".git", "node_modules", ".venv", "venv", "dist", "build", ".next", "target", "__pycache__"]);

export function expandHome(path: string): string {
  const trimmed = path.trim();
  if (trimmed === "~") return homedir();
  return /^~[/\\]/.test(trimmed) ? join(homedir(), trimmed.slice(2)) : trimmed;
}

/** Where projects live on systems other than Windows. */
export const sharedProjectsRoot = (): string => resolve(homedir(), ".local/share/slate/projects");

/** Where projects live unless SLATE_PROJECTS points somewhere else. */
export function projectsRoot(env: Record<string, string | undefined> = process.env, platform: string = process.platform): string {
  const configured = env.SLATE_PROJECTS?.trim();
  if (configured) return resolve(expandHome(configured));
  return platform === "win32" ? resolve("C:/dev/slate") : sharedProjectsRoot();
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
  const segment =
    trimmed
      .split(/[/\\:]/)
      .filter(Boolean)
      .pop() ?? "";
  return segment.replace(/\.git$/i, "");
}

/** A single path segment, safe to join onto the workspace root. */
function segment(name: string): string {
  if (!name || name === "." || name === ".." || /[/\\\0]/.test(name)) throw new Error(`invalid project name "${name}"`);
  return name;
}

export function projectDir(root: string, name: string): string {
  return join(resolve(root), segment(name));
}

/** Resolves a project-relative path, refusing anything that escapes it. */
export function insideProject(dir: string, relative: string): string {
  const full = resolve(dir, relative);
  if (full !== dir && !full.startsWith(dir + sep)) throw new Error(`"${relative}" is outside the project`);
  return full;
}

export async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------ workspace meta

/** Workspace settings live next to the designs, in one small JSON file. */
export const WORKSPACE_FILE = ".slate-workspace.json";

interface WorkspaceMeta {
  version: 1;
  codebase?: { path: string; connectedAt: string };
  liveUrl?: string;
  framework?: Framework;
  look?: Look;
  /** Epics, projects, pages and queries its designs are tracked against. */
  tracking?: string[];
  /** Where its versions are pushed; the address itself is kept by git. */
  remote?: { branch: string; autoPush: boolean };
}

export async function readMeta(dir: string): Promise<WorkspaceMeta> {
  try {
    const value = (await Bun.file(join(dir, WORKSPACE_FILE)).json()) as WorkspaceMeta;
    if (!value || typeof value !== "object") return { version: 1 };
    const meta: WorkspaceMeta = { ...value, version: 1 };
    if (!isFramework(meta.framework)) delete meta.framework;
    return meta;
  } catch {
    return { version: 1 };
  }
}

export async function writeMeta(dir: string, meta: WorkspaceMeta): Promise<void> {
  await Bun.write(join(dir, WORKSPACE_FILE), `${JSON.stringify(meta, null, 2)}\n`);
}

export async function updateMeta(dir: string, values: Partial<WorkspaceMeta>): Promise<void> {
  await writeMeta(dir, { ...(await readMeta(dir)), ...values });
}

/** The folder of a project that exists. */
export async function projectFolder(root: string, name: string): Promise<string> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  return dir;
}

async function projectInfo(name: string, dir: string): Promise<ProjectInfo> {
  const [files, meta] = await Promise.all([listSlateFiles(dir), readMeta(dir)]);
  const path = meta.codebase?.path;
  return {
    name,
    path: dir,
    files,
    codebase: path ? { path, name: basename(path), connectedAt: meta.codebase?.connectedAt ?? "", exists: await exists(path) } : null,
    liveUrl: meta.liveUrl ?? null,
    framework: meta.framework ?? null,
    look: isLook(meta.look) ? meta.look : null,
    tracking: (meta.tracking ?? []).filter((source) => typeof source === "string"),
  };
}

/** Paths the file API never touches: versioning data and workspace settings. */
export function guardWorkspacePath(relative: string): void {
  const parts = relative.split(/[/\\]/);
  if (parts.includes(".git")) throw new Error(`"${relative}" is not a design file`);
  if (parts.includes(WORKSPACE_FILE)) throw new Error(`"${WORKSPACE_FILE}" is managed by the workspace`);
}

/** Every .slate file under a project, skipping hidden and junk directories. */
export async function listSlateFiles(dir: string): Promise<ProjectFile[]> {
  const files: ProjectFile[] = [];
  const glob = new Bun.Glob("**/*.slate");
  for await (const found of glob.scan({ cwd: dir, onlyFiles: true })) {
    const rel = found.replaceAll(sep, "/");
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
    projects.push(await projectInfo(entry.name, dir));
  }
  return projects.sort((a, b) => a.name.localeCompare(b.name));
}

export async function readProject(root: string, name: string): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  return projectInfo(name, dir);
}

export async function readProjectFile(root: string, name: string, relative: string): Promise<string> {
  guardWorkspacePath(relative);
  const file = insideProject(projectDir(root, name), relative);
  const handle = Bun.file(file);
  if (!(await handle.exists())) throw new Error(`no file "${relative}" in ${name}`);
  return await handle.text();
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

/** Built-in templates plus every .slate in <root>/.templates - your own. */
export async function listTemplates(root: string): Promise<ProjectTemplate[]> {
  const templates = [...PROJECT_TEMPLATES];
  const dir = join(resolve(root), ".templates");
  const glob = new Bun.Glob("**/*.slate");
  try {
    for await (const found of glob.scan({ cwd: dir, onlyFiles: true })) {
      const rel = found.replaceAll(sep, "/");
      const words = basename(rel, ".slate").replace(/[-_]+/g, " ").trim();
      templates.push({
        id: `custom:${rel.slice(0, -".slate".length)}`,
        label: words ? words[0].toUpperCase() + words.slice(1) : rel,
        description: "Your own template from .templates",
        category: "custom",
        source: join(dir, rel),
      });
    }
  } catch {
    // no .templates folder - the built-ins are enough
  }
  return templates;
}

/** Text of a template: built-in samples come from the executable's assets when packaged. */
export async function templateText(template: ProjectTemplate | null): Promise<string | null> {
  if (!template?.source) return null;
  if (template.source.startsWith(SAMPLES_DIR + sep)) {
    const relative = template.source.slice(SAMPLES_DIR.length + 1).replaceAll("\\", "/");
    const embedded = await embeddedText(`samples/${relative}`);
    if (embedded !== null) return embedded;
  }
  try {
    const sample = Bun.file(template.source);
    if (await sample.exists()) return await sample.text();
  } catch {
    // A missing template falls back to the blank starter.
  }
  return null;
}
