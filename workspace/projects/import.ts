// New projects from what exists already: a git repository, a folder, a codebase or designs.

import { cp, mkdir, rm, stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { repoNameFromUrl } from "../../src/shared/git-hosts.ts";
import { commitWorkspace } from "../versions/git.ts";
import { writeMeta } from "../meta.ts";
import { exists, expandHome, projectDir, sanitizeProjectName, SKIP_DIRS } from "../paths.ts";
import { seedTemplate } from "./create.ts";
import { addDesigns, designsFrom, type NewDesign } from "./designs.ts";
import { folderAt } from "./folders.ts";
import { type ProjectInfo, readProject } from "./projects.ts";
import { webAddress } from "./settings.ts";

export interface GitImport {
  url: string;
  /** Folder name; the repository's name by default. */
  name?: string;
  /** Optional starter design added to the cloned workspace. */
  template?: string;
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
  const proc = Bun.spawn(["git", "clone", "--depth", "1", "--", url, dir], { env: process.env, stdout: "pipe", stderr: "pipe", windowsHide: true });
  const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  if (exitCode !== 0) {
    // The directory did not exist before, so everything in it is ours to undo.
    await rm(dir, { recursive: true, force: true });
    throw new Error(`git clone failed: ${stderr.trim().split("\n").slice(-3).join(" ") || `exit ${exitCode}`}`);
  }
  const seeded = await seedTemplate(root, dir, input.template);
  if (seeded) await commitWorkspace(dir, `Add starter design ${seeded}`);
  return readProject(root, name);
}

export interface FolderImport {
  path: string;
  /** Folder name; the source folder's name by default. */
  name?: string;
  /** Optional starter design added to the copied workspace. */
  template?: string;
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
  const seeded = await seedTemplate(root, dir, input.template);
  await commitWorkspace(dir, seeded ? `Import folder with ${seeded}` : "Import folder");
  return readProject(root, name);
}

export interface CodebaseImport {
  path: string;
  /** Folder name; the codebase's name by default. */
  name?: string;
  liveUrl?: string;
}

/** An empty workspace for a codebase, which stays where it is. */
async function importCodebaseProject(root: string, input: CodebaseImport): Promise<ProjectInfo> {
  const source = await folderAt(input.path);
  const name = sanitizeProjectName(input.name?.trim() || basename(source));
  const dir = projectDir(root, name);
  if (await exists(dir)) throw new Error(`"${name}" already exists - choose another name`);
  const liveUrl = input.liveUrl?.trim() ? webAddress(input.liveUrl) : undefined;
  await mkdir(dir, { recursive: true });
  await writeMeta(dir, { version: 1, codebase: { path: source, connectedAt: new Date().toISOString() }, ...(liveUrl ? { liveUrl } : {}) });
  return readProject(root, name);
}

/** A project made of designs from the computer of whoever adds them. */
export async function importDesigns(root: string, input: { name: string; designs: NewDesign[] }): Promise<ProjectInfo> {
  const name = sanitizeProjectName(input.name);
  const dir = projectDir(root, name);
  if (await exists(dir)) throw new Error(`"${name}" already exists - choose another name`);
  if (input.designs.length === 0) throw new Error("there is no design to add");
  await mkdir(dir, { recursive: true });
  try {
    await addDesigns(root, name, input.designs);
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  return readProject(root, name);
}

const textOf = (value: unknown): string => String(value ?? "");
const optional = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);

/** Makes a project of what a request { kind, … } names. */
export async function importProject(root: string, body: Record<string, unknown>): Promise<ProjectInfo> {
  const name = optional(body.name);
  const template = optional(body.template);
  const path = textOf(body.path);
  switch (body.kind) {
    case "git":
      return importGitProject(root, { url: textOf(body.url), name, template });
    case "folder":
      return importFolderProject(root, { path, name, template });
    case "codebase":
      return importCodebaseProject(root, { path, name, liveUrl: optional(body.liveUrl) });
    case "files":
      return importDesigns(root, { name: textOf(body.name), designs: designsFrom(body.designs) });
    default:
      throw new Error('import kind must be "git", "folder", "codebase" or "files"');
  }
}
