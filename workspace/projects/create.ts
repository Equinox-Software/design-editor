// New projects from a template.

import { mkdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { commitWorkspace } from "../versions/git.ts";
import { updateMeta } from "../meta.ts";
import { exists, projectDir, sanitizeProjectName } from "../paths.ts";
import { type ProjectInfo, readProject } from "./projects.ts";
import { listTemplates, templateText, writeDesign } from "./templates.ts";

/** Adds a starter design from a template to an existing project; returns its path. */
export async function seedTemplate(root: string, dir: string, templateId: string | undefined): Promise<string | null> {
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
