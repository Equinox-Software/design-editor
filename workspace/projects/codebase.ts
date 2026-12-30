// The code a project is connected to, and drawing its screens.

import { type CodeScreens, openCodebase } from "../../codebase/scan.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { readMeta, writeMeta } from "../meta.ts";
import { exists, projectDir } from "../paths.ts";
import { folderAt } from "./folders.ts";
import { type ProjectInfo, readProject } from "./projects.ts";

const LANGUAGE = /^[a-z]{2}$/;
export const languageOf = (value: unknown): string => (typeof value === "string" && LANGUAGE.test(value) ? value : "en");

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

async function connectedCodebase(root: string, name: string): Promise<string> {
  const { codebase } = await readProject(root, name);
  if (!codebase) throw new Error(`"${name}" has no connected codebase`);
  if (!codebase.exists) throw new Error(`"${codebase.path}" does not exist any more`);
  return codebase.path;
}
