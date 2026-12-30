// Projects on disk: a project is a folder of .slate files with its settings beside them.

import { readdir, stat } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import type { Framework } from "../../src/core/components/components.ts";
import { isLook, type Look } from "../../src/core/components/looks.ts";
import { readMeta } from "../meta.ts";
import { exists, guardWorkspacePath, insideProject, projectDir, projectsRoot, SKIP_DIRS } from "../paths.ts";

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
