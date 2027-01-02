// Where a tool call takes its design from, and saving it again.

import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { findingChanges } from "../src/core/checks/compare-findings.ts";
import { countText, findingLines } from "../src/core/checks/findings.ts";
import { unknownLineTexts } from "../src/core/checks/unknown-line-checks.ts";
import { parseDesign } from "../src/core/format/parse.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { parseWithLibraries } from "../src/core/format/library.ts";
import type { DesignDoc, DesignNode } from "../src/core/design/model.ts";
import { expandHome, projectsRoot } from "../workspace/paths.ts";
import { contentVersion, writeProjectFile } from "../workspace/versions/save.ts";
import { findNode } from "../src/core/design/tree.ts";
import { compareDesigns } from "../src/core/editing/compare.ts";
import { changedLines } from "../src/shared/line-diff.ts";
import { LONGEST_ANSWER } from "./answer-size.ts";

const MOST_CHANGES = 80;
const MOST_PROBLEMS = 20;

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
export async function readSource(args: Record<string, unknown>): Promise<DesignSource> {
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
export async function parseSource({ text, path }: DesignSource): Promise<DesignDoc> {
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

/** What an edit did: its changed lines, and the problems that came and went with it. */
function describeChange(before: DesignDoc, after: DesignDoc, texts: { before: string; after: string }): string[] {
  const changes = changedLines(texts.before, texts.after);
  if (changes.length === 0) return ["The design is the same as before."];
  const { added, solved } = findingChanges(before, after, compareDesigns(before, after));
  const shown = changes.slice(0, MOST_CHANGES);
  return [
    "Changed lines:",
    ...shown.map(({ sign, line, text }) => `${sign} ${line}: ${text}`),
    ...(changes.length > shown.length ? [`… ${changes.length - shown.length} more`] : []),
    ...(added.length > 0 ? [`New problems (${countText(added)}):`, ...added.slice(0, MOST_PROBLEMS).flatMap((finding) => findingLines(finding, true))] : []),
    ...(added.length > MOST_PROBLEMS ? [`… ${added.length - MOST_PROBLEMS} more, see checks_run`] : []),
    ...(solved.length > 0 ? [`Solved problems: ${countText(solved)}`] : []),
  ];
}

/** Makes a change, saves it when asked to, and tells what it did. An inline design comes back changed. */
export async function change(args: Record<string, unknown>, edit: (doc: DesignDoc) => string): Promise<string> {
  const source = await readSource(args);
  const isSaved = args.save === true || args.save === "true";
  if (isSaved && source.path === null) throw new Error("`save` needs the design as `path`");
  const doc = await parseSource(source);
  const message = [...unknownLineTexts(doc).map((line) => `warning ${line}`), edit(doc)];
  const after = serializeDesign(doc);
  const original = await parseSource(source);
  const changed = await parseSource({ text: after, path: source.path });
  message.push(...describeChange(original, changed, { before: serializeDesign(original), after }));
  if (isSaved) {
    await saveDesign(source.path!, source.text, after);
    return [...message, `saved ${source.path}`].join("\n");
  }
  if (source.path !== null) return [...message, "Not saved: pass `save: true` to write it to the file."].join("\n");
  const whole = [...message, "", after].join("\n");
  return whole.length <= LONGEST_ANSWER
    ? whole
    : [...message, "The changed design is too long to return: write it to a file and pass its `path` with `save: true`."].join("\n");
}

export function nodeAt(doc: DesignDoc, id: string): DesignNode {
  const node = findNode(doc.root, id);
  if (!node) throw new Error(`no node with id ${id}`);
  return node;
}
