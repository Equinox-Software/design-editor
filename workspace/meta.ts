// The settings of a project, in one small file beside its designs.

import { join } from "node:path";
import { type Framework, isFramework } from "../src/core/components/components.ts";
import type { Look } from "../src/core/components/looks.ts";
import { WORKSPACE_FILE } from "./paths.ts";

export interface WorkspaceMeta {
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

export async function writeMeta(dir: string, meta: WorkspaceMeta): Promise<void> {
  await Bun.write(join(dir, WORKSPACE_FILE), `${JSON.stringify(meta, null, 2)}\n`);
}

export async function updateMeta(dir: string, values: Partial<WorkspaceMeta>): Promise<void> {
  await writeMeta(dir, { ...(await readMeta(dir)), ...values });
}
