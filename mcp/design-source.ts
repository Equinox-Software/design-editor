// Where a tool call takes its design from, and saving it again.

import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { unknownLineTexts } from "../src/core/checks/unknown-line-checks.ts";
import { parseDesign } from "../src/core/format/parse.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { parseWithLibraries } from "../src/core/format/library.ts";
import type { DesignDoc, DesignNode } from "../src/core/design/model.ts";
import { expandHome, projectsRoot } from "../workspace/paths.ts";
import { contentVersion, writeProjectFile } from "../workspace/versions/save.ts";
import { findNode } from "../src/core/design/tree.ts";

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
  const answer = [...unknownLineTexts(doc).map((line) => `warning ${line}`), edit(doc)].join("\n");
  if (args.save !== true && args.save !== "true") return answer;
  if (source.path === null) throw new Error("`save` needs the design as `path`");
  const after = serializeDesign(doc);
  await saveDesign(source.path, source.text, after);
  const note = answer.endsWith(after) ? answer.slice(0, -after.length).trim() : answer;
  return `${note ? `${note}\n` : ""}saved ${source.path}`;
}

/** What an edit says, with the changed design below it. */
export const withDesign = (message: string, doc: DesignDoc): string => [message, "", serializeDesign(doc)].join("\n");

export function nodeAt(doc: DesignDoc, id: string): DesignNode {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  return node;
}
