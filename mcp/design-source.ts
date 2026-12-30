// Where a tool call takes its design from, and saving it again.

import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { readEditorContext } from "../workspace/agents/editor-context.ts";
import { describeLayers, tasksOf } from "../src/core/flow/agent-tags.ts";
import { parseDesign } from "../src/core/format/parse.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { computeLayout } from "../src/core/geometry/layout.ts";
import { parseWithLibraries } from "../src/core/format/library.ts";
import { type DesignDoc, type DesignNode, findNode } from "../src/core/design/model.ts";
import { expandHome, projectsRoot } from "../workspace/paths.ts";
import { listProjects } from "../workspace/projects/projects.ts";
import { contentVersion, writeProjectFile } from "../workspace/versions/save.ts";

/** LLM-facing ids: the index path in the tree, stable across parses of the same design. */
export function assignPathIds(doc: DesignDoc): DesignDoc {
  const visit = (nodes: DesignNode[], prefix: string): void => {
    nodes.forEach((node, index) => {
      node.id = prefix ? `${prefix}.${index}` : String(index);
      visit(node.children, node.id);
    });
  };
  visit(doc.root, "");
  return doc;
}

interface DesignSource {
  text: string;
  path: string | null;
}

/** Reads the design an edit is made to. */
async function readSource(args: Record<string, unknown>): Promise<DesignSource> {
  if (typeof args.design === "string" && args.design.trim()) return { text: args.design, path: null };
  if (typeof args.path === "string" && args.path.trim()) {
    const path = resolve(expandHome(args.path.trim()));
    const file = Bun.file(path);
    if (!(await file.exists())) throw new Error(`no design file at ${args.path}`);
    return { text: await file.text(), path };
  }
  throw new Error("pass the design in `design` (.slate source) or in `path` (a .slate file)");
}

export async function loadDesign(args: Record<string, unknown>): Promise<DesignDoc> {
  return parseSource(await readSource(args));
}

/** Parses a design; the libraries of one in a file are read from beside it. */
async function parseSource({ text, path }: DesignSource): Promise<DesignDoc> {
  if (path === null) return assignPathIds(parseDesign(text));
  const doc = await parseWithLibraries(text, basename(path), async (library) => {
    try {
      const file = Bun.file(resolve(dirname(path), library));
      return (await file.exists()) ? await file.text() : null;
    } catch {
      return null;
    }
  });
  return assignPathIds(doc);
}

/** Writes a file; one of a project gets a version in its history, like a save in the editor. */
async function saveDesign(path: string, before: string, after: string): Promise<void> {
  const root = projectsRoot();
  const [project, ...rest] = relative(root, path).split(sep);
  if (isAbsolute(project) || project === ".." || rest.length === 0) await Bun.write(path, after);
  else await writeProjectFile(root, project, rest.join("/"), after, contentVersion(before));
}

/** Makes a change and returns what `edit` says about it, or saves it when asked to. */
export async function change(args: Record<string, unknown>, edit: (doc: DesignDoc) => string): Promise<string> {
  const source = await readSource(args);
  const doc = await parseSource(source);
  const answer = edit(doc);
  if (args.save !== true && args.save !== "true") return answer;
  if (source.path === null) throw new Error("`save` needs the design as `path`");
  const after = serializeDesign(doc);
  await saveDesign(source.path, source.text, after);
  const note = answer.endsWith(after) ? answer.slice(0, -after.length).trim() : answer;
  return `${note ? `${note}\n` : ""}saved ${source.path}`;
}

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
