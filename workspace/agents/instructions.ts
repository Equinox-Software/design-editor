// Where a coding agent can work, and what it is told about the design.

import { join, resolve } from "node:path";
import { readProject } from "../projects/projects.ts";

const FORMAT_DOCS = join(import.meta.dir, "../../docs/design-editor.md");

type Place = "code" | "design";

/** The folders an agent can work in: the connected codebase and the project with the designs. */
export async function placesOf(root: string, name: string): Promise<Array<{ place: Place; folder: string; label: string }>> {
  const project = await readProject(root, name);
  const code = project.codebase?.exists ? [{ place: "code" as const, folder: project.codebase.path, label: project.codebase.name }] : [];
  return [...code, { place: "design", folder: project.path, label: `${project.name} designs` }];
}

/** The instruction, with what an agent needs to know to change the design. */
export function agentMessage(message: string, file: string): string {
  return `${message.trim()}

---
The design is the text file ${file}
- Edit that file to change the design. The editor has it open and shows every saved change at once.
- Its format is explained in ${FORMAT_DOCS}
- A line \`task "…"\` in a layer is an open task. Remove the line when the task is done.
- With the MCP tools of \`slate-layout\` you can measure, check and change layouts: pass the file as \`path\` and \`save: true\`.
`;
}

/** The design an instruction { project, path, message } is about. */
export async function designFor(root: string, input: Record<string, unknown>): Promise<{ name: string; file: string; message: string }> {
  const name = String(input.project ?? "");
  const relative = String(input.path ?? "");
  const project = await readProject(root, name);
  if (!project.files.some((file) => file.path === relative)) throw new Error(`no file "${relative}" in ${name}`);
  const message = String(input.message ?? "").trim();
  if (!message) throw new Error("the instruction is empty");
  return { name, file: resolve(project.path, relative), message };
}
