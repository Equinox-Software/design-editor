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
import { openCodebase, type CodeScreens } from "../codebase/scan.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { isFramework, type Framework } from "../src/core/components.ts";
import { parseSource, sourceText } from "../src/core/tracking.ts";
import { isLook, LOOKS, type Look } from "../src/core/looks.ts";
import { embeddedText } from "./assets.ts";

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

export interface HistoryEntry {
  hash: string;
  short: string;
  subject: string;
  author: string;
  /** ISO date of the commit. */
  date: string;
}

export interface CommitDetail {
  entry: HistoryEntry;
  files: Array<{ path: string; additions: number; deletions: number }>;
  patch: string;
}

export interface ProjectTemplate {
  id: string;
  label: string;
  description: string;
  /** Absolute .slate file to start from, or null for the blank starter. */
  source: string | null;
  /** The look a project made from it starts with. */
  look?: Look;
}

export const SAMPLES_DIR = resolve(import.meta.dir, "../samples");

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: "blank", label: "Blank design", description: "An empty Home screen to start from.", source: null },
  { id: "moonbox", label: "Moonbox player", description: "A music player with cover art and a progress bar.", source: join(SAMPLES_DIR, "moonbox.slate") },
  { id: "search-form", label: "MUI search form", description: "A JSONForms search form with MUI controls.", source: join(SAMPLES_DIR, "search-form.slate") },
  { id: "shop-flow", label: "Shop flow", description: "Login, catalog and cart as linked screens.", source: join(SAMPLES_DIR, "shop-flow.slate") },
  { id: "icon-sheet", label: "Icon sheet", description: "A sheet of icon layers to browse the catalogs.", source: join(SAMPLES_DIR, "icons.slate") },
  { id: "reisetipps", label: "Reisetipps guide", description: "A travel guide layout with cards and images.", source: join(SAMPLES_DIR, "reisetipps.slate") },
  { id: "egui-app", label: "Rust egui app", description: "A desktop app window: top bar, sidebar and a page - ready for the Rust tab.", source: join(SAMPLES_DIR, "egui-app.slate"), look: "egui" },
];

/** Directories never worth importing, listing or searching. */
export const SKIP_DIRS = new Set([".git", "node_modules", ".venv", "venv", "dist", "build", ".next", "target", "__pycache__"]);

export function expandHome(path: string): string {
  const trimmed = path.trim();
  if (trimmed === "~") return homedir();
  return /^~[/\\]/.test(trimmed) ? join(homedir(), trimmed.slice(2)) : trimmed;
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
  const segment = trimmed.split(/[/\\:]/).filter(Boolean).pop() ?? "";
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

// ------------------------------------------------------------ workspace meta

/** Workspace settings live next to the designs, in one small JSON file. */
const WORKSPACE_FILE = ".slate-workspace.json";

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

async function writeMeta(dir: string, meta: WorkspaceMeta): Promise<void> {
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
function guardWorkspacePath(relative: string): void {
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

/** Names the content of a file, so a save can tell whether it changed since it was read. */
export const contentVersion = (text: string): string => Bun.hash(text).toString(16);

/** The file holds something else than the content a save was based on. */
export class ConflictError extends Error {
  constructor(
    relative: string,
    readonly version: string | null,
  ) {
    super(`"${relative}" was changed by someone else since it was opened`);
  }
}

const MAX_NOTE = 200;
const saveQueues = new Map<string, Promise<unknown>>();

/** Writes a file. With `base`, the version it was read as, a change made in between is not overwritten; null expects no file. */
export async function writeProjectFile(root: string, name: string, relative: string, content: string, base?: string | null, note = ""): Promise<HistoryEntry | null> {
  guardWorkspacePath(relative);
  const dir = projectDir(root, name);
  const file = insideProject(dir, relative);
  if (file === dir) throw new Error("a file path is required");
  // Two saves of one file must not both pass the check before either one writes.
  const written = (saveQueues.get(file) ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      if (base !== undefined) {
        const handle = Bun.file(file);
        const version = (await handle.exists()) ? contentVersion(await handle.text()) : null;
        if (version !== base && version !== contentVersion(content)) throw new ConflictError(relative, version);
      }
      await mkdir(dirname(file), { recursive: true });
      await Bun.write(file, content);
    });
  saveQueues.set(file, written);
  void written
    .catch(() => {})
    .then(() => {
      if (saveQueues.get(file) === written) saveQueues.delete(file);
    });
  await written;
  return commitWorkspace(dir, note.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE) || `Save ${relative}`);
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
        source: join(dir, rel),
      });
    }
  } catch {
    // no .templates folder - the built-ins are enough
  }
  return templates;
}

/** Text of a template: built-in samples come from the executable's assets when packaged. */
async function templateText(template: ProjectTemplate | null): Promise<string | null> {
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

/** Writes a template's design (the blank starter when it has none) as `file`. */
async function writeDesign(dir: string, file: string, template: ProjectTemplate | null, name: string): Promise<void> {
  await Bun.write(join(dir, file), (await templateText(template)) ?? starterDesign(name));
}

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
  const proc = Bun.spawn(["git", "clone", "--depth", "1", "--", url, dir], { stdout: "pipe", stderr: "pipe" });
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
}

/** A folder listing for the wizard's local-folder picker. */
export async function browseFolder(rawPath: string): Promise<BrowseResult> {
  const target = resolve(expandHome(rawPath) || homedir());
  const entries = await readdir(target, { withFileTypes: true });
  const dirs = entries
    .filter((entry) => entry.isDirectory() && !SKIP_DIRS.has(entry.name))
    .map((entry) => ({ name: entry.name, path: join(target, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { path: target, parent: dirname(target) === target ? null : dirname(target), dirs };
}

// ------------------------------------------------------------------ versions
//
// A workspace is also a git repository: every save through the editor becomes a
// commit, so the Projects tab can show the history of a workspace's UI changes
// and bring an old version back. Versioning is best effort - a save must never
// fail because git did.

export interface GitResult {
  /** Null when it was stopped for taking too long. */
  code: number | null;
  stdout: string;
  stderr: string;
}

export async function git(dir: string, args: string[], timeout?: number): Promise<GitResult> {
  const proc = Bun.spawn(["git", "--no-optional-locks", ...args], {
    cwd: dir,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
    timeout,
  });
  const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  return { code: proc.signalCode ? null : code, stdout, stderr };
}

/** Git work that makes a commit. A machine without a git identity still gets versions, under a tool name. */
export async function gitAsAuthor(dir: string, args: string[]): Promise<GitResult> {
  const result = await git(dir, args);
  if (result.code === 0 || !/who you are|auto-detect|empty ident/i.test(result.stderr)) return result;
  return git(dir, ["-c", "user.name=Slate", "-c", "user.email=slate@localhost", ...args]);
}

async function isRepo(dir: string): Promise<boolean> {
  return exists(join(dir, ".git"));
}

export async function ensureRepo(dir: string): Promise<void> {
  if (await isRepo(dir)) return;
  let init = await git(dir, ["init", "-q", "-b", "main"]);
  if (init.code !== 0) init = await git(dir, ["init", "-q"]); // git before 2.28 has no -b
  if (init.code !== 0) throw new Error(`git init failed: ${init.stderr.trim()}`);
}

/**
 * Keeps the workspace settings out of the versions: the codebase link is
 * machine-local configuration, and restoring an old design version should not
 * silently drop it. `.git/info/exclude` is local, so imported repos stay clean.
 */
export async function ignoreWorkspaceMeta(dir: string): Promise<void> {
  const exclude = join(dir, ".git", "info", "exclude");
  const current = await Bun.file(exclude).text().catch(() => "");
  if (current.split("\n").some((line) => line.trim() === WORKSPACE_FILE)) return;
  await mkdir(dirname(exclude), { recursive: true });
  await Bun.write(exclude, `${current}${current && !current.endsWith("\n") ? "\n" : ""}${WORKSPACE_FILE}\n`);
}

const LOG_FORMAT = "%H%x1f%s%x1f%aI%x1f%an";

function parseLogEntry(line: string): HistoryEntry {
  const [hash, subject, date, author] = line.split("\x1f");
  return { hash: hash ?? "", short: (hash ?? "").slice(0, 7), subject: subject ?? "", date: date ?? "", author: author ?? "" };
}

// Git operations on one workspace run one at a time; parallel saves would
// otherwise fight over the index lock.
const commitQueues = new Map<string, Promise<unknown>>();

/** Runs git work on a workspace after what is already waiting for it. */
export function inRepository<T>(dir: string, work: () => Promise<T>): Promise<T> {
  const next = (commitQueues.get(dir) ?? Promise.resolve()).catch(() => {}).then(work);
  commitQueues.set(dir, next);
  void next
    .catch(() => {})
    .then(() => {
      if (commitQueues.get(dir) === next) commitQueues.delete(dir);
    });
  return next;
}

/** Commits every change in a workspace; resolves to the new commit or null. */
export const commitWorkspace = (dir: string, message: string): Promise<HistoryEntry | null> => inRepository(dir, () => commitNow(dir, message)).catch(() => null);

async function commitNow(dir: string, message: string): Promise<HistoryEntry | null> {
  await ensureRepo(dir);
  await ignoreWorkspaceMeta(dir);
  if ((await git(dir, ["add", "-A"])).code !== 0) return null;
  if (!(await git(dir, ["status", "--porcelain"])).stdout.trim()) return null;
  const commit = await gitAsAuthor(dir, ["commit", "-q", "--no-verify", "-m", message]);
  if (commit.code !== 0) return null;
  const head = await git(dir, ["log", "-1", `--format=${LOG_FORMAT}`]);
  return head.code === 0 ? parseLogEntry(head.stdout.trim()) : null;
}

/** Agents and other programs write files without making a version of them. */
export const commitOthersWork = (dir: string): Promise<HistoryEntry | null> => commitWorkspace(dir, "Edited outside of Slate");

/** Recent commits of a workspace, newest first; empty when it has none. */
export async function projectHistory(root: string, name: string, file: string | null = null, limit = 50): Promise<HistoryEntry[]> {
  const dir = projectDir(root, name);
  if (!(await exists(dir)) || !(await isRepo(dir))) return [];
  await commitOthersWork(dir);
  const log = await git(dir, ["log", `-n${limit}`, `--format=${LOG_FORMAT}`, ...(file === null ? [] : ["--", `:(literal)${file}`])]);
  // An empty repository exits non-zero: there simply is no history yet.
  if (log.code !== 0) return [];
  return log.stdout.split("\n").filter(Boolean).map(parseLogEntry);
}

const COMMIT_HASH = /^[0-9a-f]{4,40}$/i;

function commitHash(raw: string): string {
  const hash = raw.trim();
  if (!COMMIT_HASH.test(hash)) throw new Error(`"${raw}" is not a commit`);
  return hash;
}

async function existingCommit(dir: string, name: string, raw: string): Promise<string> {
  const commit = commitHash(raw);
  const known = await git(dir, ["rev-parse", "--verify", "--quiet", `${commit}^{commit}`]);
  if (known.code !== 0) throw new Error(`no commit ${raw} in "${name}"`);
  return commit;
}

const MAX_PATCH = 200_000;

/** One commit with its changed files and patch (capped for the browser). */
export async function projectCommit(root: string, name: string, hash: string): Promise<CommitDetail> {
  const dir = projectDir(root, name);
  const commit = await existingCommit(dir, name, hash);
  const shown = await git(dir, ["show", "--no-color", "--no-ext-diff", `--format=${LOG_FORMAT}`, "--patch", commit]);
  if (shown.code !== 0) throw new Error(shown.stderr.trim() || `no commit ${hash} in "${name}"`);
  const [header, ...body] = shown.stdout.split("\n");
  const stats = await git(dir, ["show", "--no-color", "--format=", "--numstat", commit]);
  const files = stats.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [additions, deletions, path] = line.split("\t");
      return { path: path ?? "", additions: Number(additions) || 0, deletions: Number(deletions) || 0 };
    });
  let patch = body.join("\n");
  if (patch.length > MAX_PATCH) patch = `${patch.slice(0, MAX_PATCH)}\n… diff truncated …`;
  return { entry: parseLogEntry(header), files, patch };
}

/** A design as it was in a commit. */
export async function projectFileAt(root: string, name: string, hash: string, relative: string): Promise<string> {
  guardWorkspacePath(relative);
  const dir = projectDir(root, name);
  insideProject(dir, relative);
  const commit = await existingCommit(dir, name, hash);
  const shown = await git(dir, ["show", `${commit}:./${relative.replaceAll("\\", "/")}`]);
  if (shown.code !== 0) throw new Error(`"${relative}" did not exist in ${hash}`);
  return shown.stdout;
}

/** Puts a commit's files back and records that as a new commit. */
export async function restoreCommit(root: string, name: string, hash: string): Promise<HistoryEntry | null> {
  const dir = projectDir(root, name);
  const commit = await existingCommit(dir, name, hash);
  const subject = await git(dir, ["log", "-1", "--format=%s", commit]);
  if (subject.code !== 0) throw new Error(subject.stderr.trim() || `no commit ${hash} in "${name}"`);
  // Exactly the index/worktree half of `git reset --hard <hash>`, without moving
  // HEAD - the history stays append-only.
  const restored = await git(dir, ["read-tree", "--reset", "-u", commit]);
  if (restored.code !== 0) throw new Error(restored.stderr.trim() || "could not restore the commit");
  return commitWorkspace(dir, `Restore ${commit.slice(0, 7)}${subject.stdout.trim() ? `: ${subject.stdout.trim()}` : ""}`);
}

// -------------------------------------------------------------- codebase link

/** The absolute path of a folder a person typed or picked. */
async function folderAt(rawPath: string): Promise<string> {
  const raw = rawPath.trim();
  if (!raw) throw new Error("a codebase path is required");
  const path = resolve(expandHome(raw));
  const info = await stat(path).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`"${rawPath}" is not a folder`);
  return path;
}

function webAddress(raw: string): string {
  const text = raw.trim();
  const url = URL.parse(/^[a-z]+:\/\//i.test(text) ? text : `http://${text}`);
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error(`"${raw}" is not a web address`);
  return url.href;
}

/** Remembers where the web app of a workspace runs; an empty address forgets it. */
export async function setLiveUrl(root: string, name: string, address: string): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  const { liveUrl: _old, ...meta } = await readMeta(dir);
  await writeMeta(dir, address.trim() ? { ...meta, liveUrl: webAddress(address) } : meta);
  return readProject(root, name);
}

/** Remembers the component framework chosen in the project settings. */
export async function setProjectFramework(root: string, name: string, framework: Framework): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  if (!isFramework(framework)) throw new Error(`unknown framework "${String(framework)}"`);
  const meta = await readMeta(dir);
  meta.framework = framework;
  await writeMeta(dir, meta);
  return readProject(root, name);
}

/** Remembers the look the designs of a workspace are shown in; null forgets it. */
export async function setLook(root: string, name: string, look: unknown): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  if (look !== null && !isLook(look)) throw new Error(`"${look}" is not a look - expected ${LOOKS.map(({ id }) => id).join(", ")}`);
  const { look: _old, ...meta } = await readMeta(dir);
  await writeMeta(dir, look === null ? meta : { ...meta, look });
  return readProject(root, name);
}

/** Remembers what the designs of a workspace are tracked against: keys, links and queries. */
export async function setTracking(root: string, name: string, sources: unknown): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  if (!Array.isArray(sources)) throw new Error("expected a list of sources");
  const tracking = new Set<string>();
  for (const entry of sources) {
    const source = parseSource(String(entry));
    if (!source) throw new Error(`"${entry}" is no epic, project, page or JQL query`);
    tracking.add(sourceText(source));
  }
  const { tracking: _old, ...meta } = await readMeta(dir);
  await writeMeta(dir, tracking.size === 0 ? meta : { ...meta, tracking: [...tracking] });
  return readProject(root, name);
}

async function connectedCodebase(root: string, name: string): Promise<string> {
  const { codebase } = await readProject(root, name);
  if (!codebase) throw new Error(`"${name}" has no connected codebase`);
  if (!codebase.exists) throw new Error(`"${codebase.path}" does not exist any more`);
  return codebase.path;
}

const LANGUAGE = /^[a-z]{2}$/;
const languageOf = (value: unknown): string => (typeof value === "string" && LANGUAGE.test(value) ? value : "en");

/** The screens found in the connected codebase. */
export async function codebaseScreens(root: string, name: string, language: string, isFresh = false): Promise<CodeScreens> {
  return (await openCodebase(await connectedCodebase(root, name), language, isFresh)).list();
}

export interface CodeDesign {
  /** The drawn screens as a design in the .slate format. */
  design: string;
  failed: Array<{ name: string; reason: string }>;
}

const MAX_SCREEN = 4000;

export async function drawCodebaseScreens(root: string, name: string, input: Record<string, unknown>): Promise<CodeDesign> {
  const ids = Array.isArray(input.ids) ? input.ids.filter((id): id is string => typeof id === "string") : [];
  if (ids.length === 0) throw new Error("choose at least one screen");
  const [w, h] = [Number(input.width), Number(input.height)];
  const size = w >= 200 && w <= MAX_SCREEN && h >= 200 && h <= MAX_SCREEN ? { w, h } : undefined;
  const codebase = await openCodebase(await connectedCodebase(root, name), languageOf(input.lang));
  const { doc, failed } = await codebase.draw(ids, typeof input.name === "string" && input.name ? input.name : name, size);
  return { design: serializeDesign(doc), failed };
}

/** Points a workspace at the codebase whose UI is being designed. */
export async function connectCodebase(root: string, name: string, rawPath: string): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  if (!(await exists(dir))) throw new Error(`no project named "${name}"`);
  const path = await folderAt(rawPath);
  const meta = await readMeta(dir);
  meta.codebase = { path, connectedAt: new Date().toISOString() };
  await writeMeta(dir, meta);
  return readProject(root, name);
}

export async function disconnectCodebase(root: string, name: string): Promise<ProjectInfo> {
  const dir = projectDir(root, name);
  const meta = await readMeta(dir);
  if (!meta.codebase) throw new Error(`"${name}" has no connected codebase`);
  delete meta.codebase;
  await writeMeta(dir, meta);
  return readProject(root, name);
}

// ------------------------------------------------------------------ requests

/** Browsers send Origin on cross-site writes; only our own page may write. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // curl, tests, native clients
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const value = (await request.json()) as unknown;
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Handles the project routes; returns null when the path is not ours:
 *   GET  /api/projects                     workspace, templates and projects
 *   POST /api/projects                    create from a template
 *   POST /api/projects/import             clone a git repo, copy a folder or link a codebase
 *   GET  /api/projects/<name>/file        read one file (?path=relative); its version is in x-slate-version
 *   PUT  /api/projects/<name>/file        write one file (&note= what changed); 409 if x-slate-base names another version
 *   POST /api/projects/<name>/codebase    connect a codebase { path }
 *   DELETE /api/projects/<name>/codebase  disconnect it
 *   PUT  /api/projects/<name>/live        remember the running web app { url }
 *   PUT  /api/projects/<name>/framework   choose the component framework { framework }
 *   PUT  /api/projects/<name>/look        choose the component look { look }, null for none
 *   GET  /api/projects/<name>/screens     screens of the codebase (?lang=, ?fresh=1)
 *   PUT  /api/projects/<name>/tracking    what its designs are tracked against { sources }
 *   POST /api/projects/<name>/screens     draw some { ids, lang, name, width, height }
 *   GET  /api/projects/<name>/history     recent commits of the workspace (?path= of one file)
 *   GET  /api/projects/<name>/history/<hash>          one commit with its patch
 *   GET  /api/projects/<name>/history/<hash>/file     one file of that version (?path=)
 *   POST /api/projects/<name>/history/<hash>/restore  bring that version back
 *   GET  /api/fs/browse                  list folders for the folder picker (?path=)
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
        templates: (await listTemplates(root)).map(({ id, label, description }) => ({ id, label, description })),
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
      const template = typeof body.template === "string" && body.template ? body.template : undefined;
      const project =
        body.kind === "git"
          ? await importGitProject(root, { url: String(body.url ?? ""), name, template })
          : body.kind === "folder"
            ? await importFolderProject(root, { path: String(body.path ?? ""), name, template })
            : body.kind === "codebase"
              ? await importCodebaseProject(root, { path: String(body.path ?? ""), name, liveUrl: typeof body.liveUrl === "string" ? body.liveUrl : undefined })
              : (() => {
                  throw new Error('import kind must be "git", "folder" or "codebase"');
                })();
      return Response.json(project, { status: 201 });
    }

    const parts = path.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
    if (parts[0] === "api" && parts[1] === "projects" && parts[2]) {
      const name = parts[2];
      const rest = parts.slice(3);

      if (rest.length === 1 && rest[0] === "file" && url.searchParams.get("path")) {
        const relative = url.searchParams.get("path") ?? "";
        if (request.method === "GET") {
          const text = await readProjectFile(root, name, relative);
          return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "x-slate-version": contentVersion(text), "cache-control": "no-store" } });
        }
        if (request.method === "PUT") {
          const text = await request.text();
          const base = request.headers.get("x-slate-base");
          const version = await writeProjectFile(root, name, relative, text, base === null ? undefined : base === "none" ? null : base, url.searchParams.get("note") ?? "");
          return Response.json({ saved: true, project: name, path: relative, version, content: contentVersion(text) });
        }
      }

      if (rest.length === 1 && rest[0] === "codebase") {
        if (request.method === "POST") {
          const body = await jsonBody(request);
          return Response.json(await connectCodebase(root, name, String(body.path ?? "")));
        }
        if (request.method === "DELETE") return Response.json(await disconnectCodebase(root, name));
      }

      if (rest.length === 1 && rest[0] === "live" && request.method === "PUT") {
        return Response.json(await setLiveUrl(root, name, String((await jsonBody(request)).url ?? "")));
      }

      if (rest.length === 1 && rest[0] === "framework" && request.method === "PUT") {
        const body = await jsonBody(request);
        return Response.json(await setProjectFramework(root, name, body.framework as Framework));
      }
      if (rest.length === 1 && rest[0] === "look" && request.method === "PUT") {
        return Response.json(await setLook(root, name, (await jsonBody(request)).look ?? null));
      }

      if (rest.length === 1 && rest[0] === "tracking" && request.method === "PUT") {
        return Response.json(await setTracking(root, name, (await jsonBody(request)).sources));
      }

      if (rest.length === 1 && rest[0] === "screens") {
        if (request.method === "GET") {
          return Response.json(await codebaseScreens(root, name, languageOf(url.searchParams.get("lang")), url.searchParams.get("fresh") === "1"));
        }
        if (request.method === "POST") return Response.json(await drawCodebaseScreens(root, name, await jsonBody(request)));
      }

      if (rest.length === 1 && rest[0] === "history" && request.method === "GET") {
        return Response.json({ entries: await projectHistory(root, name, url.searchParams.get("path")) });
      }
      if (rest.length === 3 && rest[0] === "history" && rest[2] === "file" && request.method === "GET") {
        return new Response(await projectFileAt(root, name, rest[1], url.searchParams.get("path") ?? ""), { headers: { "content-type": "text/plain; charset=utf-8" } });
      }
      if (rest.length === 2 && rest[0] === "history" && request.method === "GET") {
        return Response.json(await projectCommit(root, name, rest[1]));
      }
      if (rest.length === 3 && rest[0] === "history" && rest[2] === "restore" && request.method === "POST") {
        return Response.json({ restored: await restoreCommit(root, name, rest[1]) });
      }
    }

    return new Response("Not found", { status: 404 });
  } catch (error) {
    if (error instanceof ConflictError) return Response.json({ error: error.message, version: error.version }, { status: 409 });
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
