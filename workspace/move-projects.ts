// Brings projects along from the folder they are kept in on other systems.

import { mkdir, rename, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { projectsRoot, sharedProjectsRoot } from "./files.ts";

const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );

/** Moves the projects once, while `to` is not there yet. Tells whether it did. */
export async function moveProjects(from: string, to: string): Promise<boolean> {
  if (from === to || (await exists(to)) || !(await exists(from))) return false;
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to);
  return true;
}

/** Leaves everything alone when SLATE_PROJECTS names the folder. */
export async function moveToDefaultRoot(): Promise<void> {
  if (process.env.SLATE_PROJECTS?.trim()) return;
  const from = sharedProjectsRoot();
  const to = projectsRoot();
  try {
    if (await moveProjects(from, to)) console.log(`Moved your projects from ${from} to ${to}`);
  } catch (error) {
    console.warn(`Your projects are still in ${from}. Move them to ${to}, or set SLATE_PROJECTS to the old folder: ${String(error)}`);
  }
}
