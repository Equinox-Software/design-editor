// Layers tagged for the agent: what "@2" in an instruction means, tasks left on
// layers for a coding agent, and the description a coding agent gets of them.
// Pure data, no DOM.

import { findRequirement } from "./requirements.ts";
import type { DesignDoc, DesignNode } from "../design/model.ts";
import { componentOf } from "../components/components.ts";
import { serializeDesign } from "../format/serialize.ts";
import type { LayoutEntry } from "../geometry/layout.ts";
import { findNode, walkNodes } from "../design/tree.ts";
import { DEFAULT_STATE, rootFrameOf, screenIdOf, screenStateOf } from "./screens.ts";
import { linkOf } from "./links.ts";

/** Names from the screen down to the layer. */
export function layerPath(doc: DesignDoc, id: string): string {
  const find = (nodes: DesignNode[], trail: string[]): string[] | null => {
    for (const node of nodes) {
      const path = [...trail, node.name];
      if (node.id === id) return path;
      const deeper = find(node.children, path);
      if (deeper) return deeper;
    }
    return null;
  };
  return (find(doc.root, []) ?? []).join(" › ");
}

/** Where layers are in the tree, such as "0.2.1": stays the same in the saved file, unlike ids. */
export function indexPaths(doc: DesignDoc, ids: Iterable<string>): string[] {
  const wanted = new Set(ids);
  const paths = new Map<string, string>();
  const visit = (nodes: DesignNode[], prefix: string): void =>
    nodes.forEach((node, index) => {
      const path = `${prefix}${index}`;
      if (wanted.has(node.id)) paths.set(node.id, path);
      if (paths.size < wanted.size) visit(node.children, `${path}.`);
    });
  visit(doc.root, "");
  return [...wanted].flatMap((id) => paths.get(id) ?? []);
}

export interface Mentions {
  /** The instruction with every "@2" taken out, or turned into the screen it stands for. */
  prompt: string;
  /** The instruction with the layers' names in place of "@2", for a reader without the tags. */
  named: string;
  /** The layers it is about: the mentioned ones, else all that are tagged. */
  ids: string[];
  /** Mentions no tag exists for. */
  unknown: string[];
}

/** Resolves mentions by the order of the tags; "to @2" names the screen of that layer. */
export function resolveMentions(doc: DesignDoc, prompt: string, tags: readonly string[]): Mentions {
  const unknown: string[] = [];
  const mentioned: string[] = [];
  const tagAt = (number: string): string | null => {
    const id = tags[Number(number) - 1];
    if (id === undefined) unknown.push(`@${number}`);
    return id ?? null;
  };
  const rest = prompt
    .replace(/\bto\s+@(\d+)\b/gi, (_, number: string) => {
      const id = tagAt(number);
      const frame = id === null ? null : rootFrameOf(doc, id);
      if (!frame) return "";
      const state = screenStateOf(frame);
      return `to ${screenIdOf(frame)}${state === DEFAULT_STATE ? "" : ` state ${state}`}`;
    })
    .replace(/@(\d+)\b/g, (_, number: string) => {
      const id = tagAt(number);
      if (id !== null && !mentioned.includes(id)) mentioned.push(id);
      return "";
    });
  const named = prompt.replace(/@(\d+)\b/g, (mention, number: string) => {
    const node = findNode(doc.root, tags[Number(number) - 1] ?? "");
    return node ? `"${node.name}"` : mention;
  });
  return { named, prompt: rest.replace(/\s+/g, " ").trim(), ids: mentioned.length > 0 ? mentioned : [...tags], unknown };
}

export interface Task {
  node: DesignNode;
  path: string;
  text: string;
}

/** Tasks left on layers, in the order of the design. */
export function tasksOf(doc: DesignDoc): Task[] {
  const tasks: Task[] = [];
  walkNodes(doc.root, (node) => {
    if (node.task) tasks.push({ node, path: layerPath(doc, node.id), text: node.task });
  });
  return tasks;
}

const MAX_SOURCE_LINES = 60;

/** The layer in the .slate format, shortened, without tokens and pictures. */
function sourceOf(doc: DesignDoc, node: DesignNode): string {
  const text = serializeDesign({ name: "", tokens: {}, root: [{ ...node, task: undefined, tracks: undefined }] });
  const lines = text
    .slice(text.indexOf("\n") + 1)
    .trim()
    .split("\n")
    .map((line) => (line.length > 200 ? `${line.slice(0, 200)}…` : line));
  return lines.length > MAX_SOURCE_LINES
    ? [...lines.slice(0, MAX_SOURCE_LINES), `… ${lines.length - MAX_SOURCE_LINES} more lines`].join("\n")
    : lines.join("\n");
}

export interface DescribedLayer {
  id: string;
  /** What to do with this layer. */
  task?: string;
}

/** The agent can look up a key of Jira, but a requirement of the design is told in full. */
function explainReference(doc: DesignDoc, ref: string): string {
  const own = findRequirement(doc, ref);
  return own ? `${ref} "${own.title}"${own.details ? ` (${own.details.replace(/\s+/g, " ")})` : ""}` : ref;
}

/** Explains layers to a coding agent that sees the files, but not the canvas. */
export function describeLayers(
  doc: DesignDoc,
  layout: ReadonlyMap<string, LayoutEntry>,
  layers: DescribedLayer[],
  context: { file?: string; prompt?: string } = {},
): string {
  const parts: string[] = [];
  if (context.prompt) parts.push(context.prompt);
  parts.push(`Design: ${doc.name}${context.file ? ` (${context.file})` : ""}`);
  layers.forEach(({ id, task }, index) => {
    const node = findNode(doc.root, id);
    const entry = layout.get(id);
    const frame = rootFrameOf(doc, id);
    if (!node || !entry || !frame) return;
    const screen = layout.get(frame.id)!;
    const state = screenStateOf(frame);
    const component = componentOf(node, node === frame);
    const link = linkOf(node);
    const lines = [
      `## @${index + 1} ${node.name}`,
      ...(task ? ["", task, ""] : [""]),
      `- Layer: ${layerPath(doc, id)}`,
      `- Screen: ${screenIdOf(frame)}${state === DEFAULT_STATE ? "" : `, state ${state}`}`,
      `- Size: ${Math.round(entry.w)} × ${Math.round(entry.h)}${node === frame ? "" : ` at ${Math.round(entry.x - screen.x)}, ${Math.round(entry.y - screen.y)} in the screen`}`,
    ];
    if (component && component !== "screen") lines.push(`- Component: ${component}`);
    if (link) lines.push(`- Leads to: ${link.screen}${link.state ? `, state ${link.state}` : ""}`);
    if (node.tracks) lines.push(`- Covers: ${node.tracks.map((ref) => explainReference(doc, ref)).join(", ")}`);
    if (node !== frame && frame.tracks) lines.push(`- The screen covers: ${frame.tracks.map((ref) => explainReference(doc, ref)).join(", ")}`);
    if (frame.source) lines.push(`- Drawn from code: ${frame.source}`);
    lines.push("", "```", sourceOf(doc, node), "```");
    parts.push(lines.join("\n"));
  });
  return `${parts.join("\n\n")}\n`;
}
