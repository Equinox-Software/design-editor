// Keeping the designs of a project in order: adding, renaming, copying and removing them.

import { mkdir, rename, rm } from "node:fs/promises";
import { basename, dirname } from "node:path";
import { commitWorkspace } from "../versions/git.ts";
import { exists, guardWorkspacePath, insideProject, isSamePlace, projectFolder } from "../paths.ts";
import { readProjectFile } from "./projects.ts";
import { starterDesign } from "./templates.ts";
import { commitOthersWork } from "../versions/history.ts";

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

async function existingDesign(root: string, name: string, path: string): Promise<{ dir: string; file: string }> {
  const dir = await projectFolder(root, name);
  guardWorkspacePath(path);
  const file = insideProject(dir, path);
  if (!path.toLowerCase().endsWith(EXTENSION) || !(await exists(file))) throw new Error(`no design "${path}" in ${name}`);
  return { dir, file };
}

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

/** The designs a request holds. */
export function designsFrom(value: unknown): NewDesign[] {
  if (!Array.isArray(value)) throw new Error("designs must be a list");
  return (value as Array<Partial<NewDesign> | null>).map((design) => {
    if (typeof design?.path !== "string" || typeof design.text !== "string") throw new Error("a design needs a path and a text");
    return { path: design.path, text: design.text };
  });
}
