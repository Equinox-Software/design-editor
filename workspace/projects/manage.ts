// Renaming and removing whole projects.

import { mkdir, rename } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { inRepository } from "../versions/git.ts";
import { exists, isSamePlace, projectDir, projectFolder, sanitizeProjectName } from "../paths.ts";
import { type ProjectInfo, readProject } from "./projects.ts";

/** Removed projects wait here, inside the workspace root, until somebody deletes them for good. */
const TRASH_DIR = ".trash";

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
