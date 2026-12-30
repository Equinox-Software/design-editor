// Projects and repositories for tests that need one to begin with. Each is made once and copied, because git takes long to start on Windows.

import { cp, mkdtemp } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { createProject } from "../../workspace/projects/create.ts";

const originals = new Map<string, Promise<string>>();

/** Copies the folder that `make` returns to `target`. It is made once for each name. */
export async function copyOf(target: string, make: (root: string) => Promise<string>, name = basename(target)): Promise<string> {
  const original = originals.get(name) ?? mkdtemp(join(homedir(), "prepared-")).then(make);
  originals.set(name, original);
  await cp(await original, target, { recursive: true });
  return target;
}

/** A project as `createProject` leaves it. */
export const preparedProject = (root: string, name: string): Promise<string> =>
  copyOf(join(root, name), async (folder) => (await createProject(folder, { name })).path);
