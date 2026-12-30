// Tools that tell what is open in the editor and which designs there are.

import { join } from "node:path";
import { findNode } from "../src/core/design/model.ts";
import { describeLayers, tasksOf } from "../src/core/flow/agent-tags.ts";
import { computeLayout } from "../src/core/geometry/layout.ts";
import { readEditorContext } from "../workspace/agents/editor-context.ts";
import { projectsRoot } from "../workspace/paths.ts";
import { listProjects } from "../workspace/projects/projects.ts";
import { loadDesign } from "./design-source.ts";
import type { Tool } from "./tool.ts";

function age(date: string, now = Date.now()): string {
  const minutes = Math.round((now - Date.parse(date)) / 60_000);
  return minutes < 1
    ? "just now"
    : minutes < 60
      ? `${minutes} min ago`
      : minutes < 48 * 60
        ? `${Math.round(minutes / 60)} h ago`
        : `${Math.round(minutes / 1440)} days ago`;
}

export async function describeEditor(root: string = projectsRoot()): Promise<string> {
  const context = await readEditorContext(root);
  if (!context) return "The Slate editor has not been opened on this machine yet.";
  if (!context.file)
    return `The design in the editor belongs to no project file (${age(context.updatedAt)}). Ask the person to save it into a project, or use design_list.`;
  const path = join(root, context.file.project, context.file.path);
  const doc = await loadDesign({ path });
  const existing = (ids: string[]): string[] => ids.filter((id) => findNode(doc.root, id));
  const tags = existing(context.tags);
  const selection = existing(context.selection);
  const tasks = tasksOf(doc).length;
  const shown = tags.length > 0 ? tags : selection;
  const ids = shown.map((id, index) => `@${index + 1} is #${id}`).join(", ");
  const facts = [
    `Open in the editor (${age(context.updatedAt)}): ${path}`,
    ...(context.isDirty
      ? ["The editor has changes that are not saved in this file yet, so layers may be off. Ask the person to save before you edit it."]
      : []),
    ...(tasks > 0 ? [`${tasks} open task(s): see agent_tasks.`] : []),
    shown.length === 0 ? "Nothing is tagged or selected." : `${tags.length > 0 ? "Tagged" : "Selected"} layers: ${ids}`,
  ];
  return shown.length === 0
    ? facts.join("\n")
    : describeLayers(
        doc,
        computeLayout(doc),
        shown.map((id) => ({ id })),
        { file: path, prompt: facts.join("\n") },
      );
}

export async function describeProjects(root: string = projectsRoot()): Promise<string> {
  const projects = await listProjects(root);
  if (projects.length === 0) return `No design projects in ${root}.`;
  const parts = await Promise.all(
    projects.map(async (project) => {
      const files = await Promise.all(
        project.files.map(async (file) => {
          const path = join(project.path, file.path);
          const tasks = await loadDesign({ path }).then(
            (doc) => tasksOf(doc).length,
            () => null,
          );
          return `- ${path}${tasks === null ? "  (not readable)" : tasks > 0 ? `  (${tasks} open task(s))` : ""}`;
        }),
      );
      return [`${project.name}${project.codebase ? `  - codebase ${project.codebase.path}` : ""}`, ...files].join("\n");
    }),
  );
  return parts.join("\n\n");
}

export const editorTools: Tool[] = [
  {
    name: "editor_context",
    description:
      'What the person has open in the Slate editor right now: the design file, the layers they selected and the ones they tagged as @1, @2, … Start here when they say "this screen", "the selected button" or "@2".',
    inputSchema: { type: "object", properties: {} },
    run: () => describeEditor(),
  },
  {
    name: "design_list",
    description: "Every design project on this machine with the paths of its .slate files, the codebase it belongs to and how many tasks are open.",
    inputSchema: { type: "object", properties: {} },
    run: () => describeProjects(),
  },
];
