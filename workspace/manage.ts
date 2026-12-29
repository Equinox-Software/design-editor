// Keeping projects and their designs in order: adding, renaming, copying and removing them.

import { mkdir, rename, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import {
  exists,
  guardWorkspacePath,
  insideProject,
  projectDir,
  projectFolder,
  type ProjectInfo,
  readProject,
  readProjectFile,
  sanitizeProjectName,
  starterDesign,
  TRASH_DIR,
} from "./files.ts";
import { commitWorkspace, inRepository } from "./git.ts";
import { commitOthersWork } from "./versions.ts";

export interface NewDesign {
  /** Where it should go in the project; a number is added when that place is taken. */
  path: string;
  text: string;
}

const EXTENSION = ".slate";
const withoutExtension = (path: string): string => (path.toLowerCase().endsWith(EXTENSION) ? path.slice(0, -EXTENSION.length) : path);

/** A path for a design from what somebody typed, with folders if there are any in it. */
export function designPath(raw: string): string {
  const parts = withoutExtension(raw.trim().replaceAll("\\", "/"))
    .split("/")
    .map((part) =>
      part
        .replace(/[:*?"<>|]+/g, "-")
        .trim()
        .replace(/^\.+|\.+$/g, ""),
    )
    .filter(Boolean);
  if (parts.length === 0) throw new Error("a design needs a name");
  return `${parts.join("/")}${EXTENSION}`;
}

async function freePath(dir: string, path: string): Promise<string> {
  const base = withoutExtension(path);
  let free = path;
  for (let index = 2; await exists(insideProject(dir, free)); index++) free = `${base}-${index}${EXTENSION}`;
  return free;
}

/** Writes designs into a project without touching the ones it has; returns where they went. */
export async function addDesigns(root: string, name: string, designs: NewDesign[]): Promise<string[]> {
  if (designs.length === 0) throw new Error("there is no design to add");
  const dir = await projectFolder(root, name);
  await commitOthersWork(dir);
  const wanted = designs.map(({ path }) => designPath(path));
  wanted.forEach(guardWorkspacePath);
  const added: string[] = [];
  for (const [index, { text }] of designs.entries()) {
    const free = await freePath(dir, wanted[index]);
    await Bun.write(insideProject(dir, free), text);
    added.push(free);
  }
  await commitWorkspace(dir, `Add ${added.length === 1 ? added[0] : `${added.length} designs`}`);
  return added;
}

export const addBlankDesign = async (root: string, name: string, path: string): Promise<string[]> => {
  const file = designPath(path);
  return addDesigns(root, name, [{ path: file, text: starterDesign(basename(file, EXTENSION).replaceAll('"', "'")) }]);
};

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

async function existingDesign(root: string, name: string, path: string): Promise<{ dir: string; file: string }> {
  const dir = await projectFolder(root, name);
  guardWorkspacePath(path);
  const file = insideProject(dir, path);
  if (!path.toLowerCase().endsWith(EXTENSION) || !(await exists(file))) throw new Error(`no design "${path}" in ${name}`);
  return { dir, file };
}

/** Whether two paths are one file for the system, which Windows and macOS decide without upper and lower case. */
const isSamePlace = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export async function renameDesign(root: string, name: string, path: string, to: string): Promise<string> {
  const { dir, file } = await existingDesign(root, name, path);
  const wanted = designPath(to);
  guardWorkspacePath(wanted);
  if (wanted === path) return path;
  const target = insideProject(dir, wanted);
  if (!isSamePlace(target, file) && (await exists(target))) throw new Error(`"${wanted}" already exists`);
  await commitOthersWork(dir);
  await mkdir(dirname(target), { recursive: true });
  await rename(file, target);
  await commitWorkspace(dir, `Rename ${path} to ${wanted}`);
  return wanted;
}

export async function copyDesign(root: string, name: string, path: string): Promise<string> {
  await existingDesign(root, name, path);
  const [copy] = await addDesigns(root, name, [{ path: `${withoutExtension(path)}-copy`, text: await readProjectFile(root, name, path) }]);
  return copy;
}

/** Removes a design; what it was before stays in the versions of the project. */
export async function removeDesign(root: string, name: string, path: string): Promise<void> {
  const { dir, file } = await existingDesign(root, name, path);
  await commitOthersWork(dir);
  await rm(file);
  await commitWorkspace(dir, `Delete ${path}`);
}

/** Moves a folder that programs may still be reading, which Windows refuses for a moment. */
async function moveFolder(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await inRepository(from, () => rename(from, to));
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      if (attempt === 5 || !["EBUSY", "EPERM", "EACCES"].includes(code)) {
        throw code ? new Error(`"${basename(from)}" is in use by another program`, { cause: error }) : error;
      }
      await Bun.sleep(attempt * 100);
    }
  }
}

export async function renameProject(root: string, name: string, to: string): Promise<ProjectInfo> {
  const dir = await projectFolder(root, name);
  const wanted = sanitizeProjectName(to);
  if (wanted === name) return readProject(root, name);
  const target = projectDir(root, wanted);
  if (!isSamePlace(target, dir) && (await exists(target))) throw new Error(`"${wanted}" already exists`);
  await moveFolder(dir, target);
  return readProject(root, wanted);
}

/** Takes a project off the list. Its folder is kept in the trash of the workspace; returns where. */
export async function removeProject(root: string, name: string): Promise<string> {
  const dir = await projectFolder(root, name);
  const trash = join(resolve(root), TRASH_DIR);
  await mkdir(trash, { recursive: true });
  let target = join(trash, name);
  for (let index = 2; await exists(target); index++) target = join(trash, `${name}-${index}`);
  await moveFolder(dir, target);
  return target;
}
