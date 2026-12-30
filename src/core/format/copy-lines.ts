// Reads the lines of a copy of a component, which only say what it changes.

import { partKeys } from "../components/component-properties.ts";
import { linkInstance, mastersOf, overridesOf, rebuildInstance } from "../components/instances.ts";
import type { DesignDoc, DesignNode, UnknownLine } from "../design/model.ts";
import { parseProperty } from "./properties.ts";
import { readQuoted } from "./text.ts";
import { keepUnknown, wordOf } from "./unknown-lines.ts";
import { COPY_WORDS, PART_WORDS } from "./words.ts";

/** The lines of layers as they are in the file, for what can only be read once all components are known. */
export type LayerLines = Map<DesignNode, UnknownLine[]>;

export interface PartLine {
  /** Names the layer of the component; empty for the copy itself. */
  key: string;
  /** What is set there, such as `fill #FFFFFF`. */
  change: string;
}

/** Reads `set "Label" fill #FFFFFF`; null for a line that sets nothing on a part. */
export function partLineOf(text: string, lineNo: number): PartLine | null {
  if (wordOf(text) !== "set") return null;
  const rest = text.slice("set".length).trim();
  const key = readQuoted(rest, 0, lineNo);
  return { key: key.value, change: rest.slice(key.end).trim() };
}

export const isSettable = ({ key, change }: PartLine): boolean => PART_WORDS.has(wordOf(change)) || (key === "" && COPY_WORDS.has(wordOf(change)));

/** Keeps the lines that cannot have an effect, in the order of the file. */
function keepAll(node: DesignNode, lines: readonly UnknownLine[]): void {
  if (lines.length === 0) return;
  lines.forEach((line) => keepUnknown(node, line));
  /** What the lines kept so far follow, since none of them is written as a known line. */
  const kept = new Map<string, string | undefined>();
  for (const line of node.unknown!.sort((a, b) => a.line - b.line)) {
    if (line.after !== undefined && kept.has(line.after)) {
      const after = kept.get(line.after);
      if (after === undefined) delete line.after;
      else line.after = after;
    }
    kept.set(line.text, line.after);
  }
}

const isPartLine = ({ text }: UnknownLine): boolean => wordOf(text) === "set";

/** Draws a copy the way its component looks, with its own changes; returns the lines that change nothing. */
function drawCopy(master: DesignNode, node: DesignNode, lines: readonly UnknownLine[]): UnknownLine[] {
  const { w, h } = node;
  rebuildInstance(master, node, new Map(), { w: master.w, h: master.h });
  const ids = new Map([...partKeys(master)].map(([key, part]) => [key, part.id]));
  const parts = new Map<string, DesignNode>();
  const visit = (nodes: DesignNode[]): void => {
    for (const child of nodes) {
      parts.set(child.part!, child);
      visit(child.children);
    }
  };
  visit(node.children);
  const left = lines.filter(({ text, line }) => {
    const part = partLineOf(text, line);
    if (!part) return !COPY_WORDS.has(wordOf(text));
    const target = part.key === "" ? node : parts.get(ids.get(part.key) ?? "");
    return !target || !isSettable(part) || !parseProperty(target, part.change, line);
  });
  if (w !== master.w || h !== master.h) rebuildInstance(master, node, overridesOf(master, node), { w, h });
  return left;
}

/** Draws the copies of components, which the file only describes by their differences. */
export function fillInstances(doc: DesignDoc, layerLines: LayerLines): void {
  const masters = mastersOf(doc);
  const done = new Set<DesignNode>();
  const fill = (node: DesignNode): void => {
    if (done.has(node)) return;
    done.add(node);
    const lines = layerLines.get(node) ?? [];
    const master = masters.get(node.instance ?? "");
    if (master) fill(master);
    if (master && node.children.length === 0) {
      keepAll(node, drawCopy(master, node, lines));
      return;
    }
    keepAll(node, lines.filter(isPartLine));
    if (master) linkInstance(master, node);
    else node.children.forEach(fill);
  };
  doc.root.forEach(fill);
}
