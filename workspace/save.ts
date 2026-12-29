// Writes designs, one save after another, and makes a version of each.

import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { guardWorkspacePath, insideProject, projectDir, type ProjectTemplate, starterDesign, templateText } from "./files.ts";
import { commitWorkspace, type HistoryEntry } from "./git.ts";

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
export async function writeProjectFile(
  root: string,
  name: string,
  relative: string,
  content: string,
  base?: string | null,
  note = "",
): Promise<HistoryEntry | null> {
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

/** Writes a template's design (the blank starter when it has none) as `file`. */
export async function writeDesign(dir: string, file: string, template: ProjectTemplate | null, name: string): Promise<void> {
  await Bun.write(join(dir, file), (await templateText(template)) ?? starterDesign(name));
}
