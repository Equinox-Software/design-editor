// Settings of a project: its live address, framework, look and requirements.

import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { type Framework, isFramework } from "../src/core/components/components.ts";
import { isLook, LOOKS } from "../src/core/components/looks.ts";
import { parseSource, sourceText } from "../src/core/flow/tracking.ts";
import { exists, expandHome, projectDir, type ProjectInfo, readMeta, readProject, writeMeta } from "./files.ts";

// -------------------------------------------------------------- codebase link

/** The absolute path of a folder a person typed or picked. */
export async function folderAt(rawPath: string): Promise<string> {
  const raw = rawPath.trim();
  if (!raw) throw new Error("a codebase path is required");
  const path = resolve(expandHome(raw));
  const info = await stat(path).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`"${rawPath}" is not a folder`);
  return path;
}

export function webAddress(raw: string): string {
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
  if (look !== null && !isLook(look)) throw new Error(`"${String(look)}" is not a look - expected ${LOOKS.map(({ id }) => id).join(", ")}`);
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

export async function connectedCodebase(root: string, name: string): Promise<string> {
  const { codebase } = await readProject(root, name);
  if (!codebase) throw new Error(`"${name}" has no connected codebase`);
  if (!codebase.exists) throw new Error(`"${codebase.path}" does not exist any more`);
  return codebase.path;
}
