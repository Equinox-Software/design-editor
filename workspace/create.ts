// New projects: from a template, a git repository, a folder or a codebase.

import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import {
  exists,
  expandHome,
  listTemplates,
  projectDir,
  type ProjectInfo,
  readProject,
  sanitizeProjectName,
  SKIP_DIRS,
  templateText,
  updateMeta,
  writeMeta,
} from "./files.ts";
import { repoNameFromUrl } from "../src/shared/git-hosts.ts";
import { commitWorkspace } from "./git.ts";
import { writeDesign } from "./save.ts";
import { folderAt, webAddress } from "./settings.ts";

/** Adds a starter design from a template to an existing project; returns its path. */
async function seedTemplate(root: string, dir: string, templateId: string | undefined): Promise<string | null> {
  if (!templateId) return null;
  const template = (await listTemplates(root)).find((entry) => entry.id === templateId);
  if (!template) return null;
  const base = template.source ? basename(template.source, ".slate") : "starter";
  let file = `${base}.slate`;
  for (let index = 2; await exists(join(dir, file)); index++) file = `${base}-${index}.slate`;
  await writeDesign(dir, file, template, base);
  return file;
}

export async function createProject(root: string, input: { name: string; template?: string }): Promise<ProjectInfo> {
  const name = sanitizeProjectName(input.name);
  const dir = projectDir(root, name);
  if (await exists(dir)) throw new Error(`"${name}" already exists`);
  const templates = await listTemplates(root);
  // An unknown or missing template falls back to the blank starter.
  const template = templates.find((entry) => entry.id === (input.template ?? "blank")) ?? templates[0];
  await mkdir(dir, { recursive: true });
  const sample = await templateText(template);
  const file = sample !== null ? basename(template.source ?? "") : `${name}.slate`;
  await writeDesign(dir, file, template, name);
  if (template.look) await updateMeta(dir, { look: template.look });
  await commitWorkspace(dir, "Create workspace");
  return readProject(root, name);
}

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
export async function importCodebaseProject(root: string, input: CodebaseImport): Promise<ProjectInfo> {
  const source = await folderAt(input.path);
  const name = sanitizeProjectName(input.name?.trim() || basename(source));
  const dir = projectDir(root, name);
  if (await exists(dir)) throw new Error(`"${name}" already exists - choose another name`);
  const liveUrl = input.liveUrl?.trim() ? webAddress(input.liveUrl) : undefined;
  await mkdir(dir, { recursive: true });
  await writeMeta(dir, { version: 1, codebase: { path: source, connectedAt: new Date().toISOString() }, ...(liveUrl ? { liveUrl } : {}) });
  return readProject(root, name);
}

export interface BrowseResult {
  path: string;
  parent: string | null;
  dirs: Array<{ name: string; path: string }>;
  /** How many designs are right in this folder. */
  designs: number;
}

/** A folder listing for the wizard's local-folder picker. */
export async function browseFolder(rawPath: string): Promise<BrowseResult> {
  const target = resolve(expandHome(rawPath) || homedir());
  const entries = await readdir(target, { withFileTypes: true });
  const dirs = entries
    .filter((entry) => entry.isDirectory() && !SKIP_DIRS.has(entry.name))
    .map((entry) => ({ name: entry.name, path: join(target, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const designs = entries.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".slate")).length;
  return { path: target, parent: dirname(target) === target ? null : dirname(target), dirs, designs };
}
