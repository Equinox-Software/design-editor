// Where projects are on disk, and which paths inside of them a request may name.

import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";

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

/** The folder of a project that exists. */
export async function projectFolder(root: string, name: string): Promise<string> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  return dir;
}

/** Workspace settings live next to the designs, in one small JSON file. */
export const WORKSPACE_FILE = ".slate-workspace.json";

/** Paths the file API never touches: versioning data and workspace settings. */
export function guardWorkspacePath(relative: string): void {
  const parts = relative.split(/[/\\]/);
  if (parts.includes(".git")) throw new Error(`"${relative}" is not a design file`);
  if (parts.includes(WORKSPACE_FILE)) throw new Error(`"${WORKSPACE_FILE}" is managed by the workspace`);
}

/** Whether two paths are one file for the system, which Windows and macOS decide without upper and lower case. */
export const isSamePlace = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
