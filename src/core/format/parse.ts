// Reads a .slate file. It throws on a malformed one and names the line.

import { linkInstance, mastersOf, overridesOf, rebuildInstance } from "../components/instances.ts";
import type { DesignDoc, DesignNode, LibraryData } from "../design/model.ts";
import { BLOCK_LINES, readerFor, SETTING_LINES } from "./document-lines.ts";
import { parseNodeHeader, parseProperty, type PartLines } from "./properties.ts";
import { fail, isNodeType } from "./words.ts";
import { partKeys } from "../components/component-properties.ts";

/** Parses a whole .slate document. Throws on malformed input, naming the line. */
export function parseDesign(source: string, options: { library?: LibraryData } = {}): DesignDoc {
  const lines = source.split(/\r?\n/);
  const doc: DesignDoc = { name: "Untitled", tokens: {}, root: [] };
  if (options.library) doc.library = options.library;
  /** The layers whose block is still open, innermost last. */
  const open: Array<{ node: DesignNode; lineNo: number }> = [];
  const partLines: PartLines = new Map();

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const line = lines[index].trim();
    if (line === "" || line.startsWith("#")) continue;

    if (line === "}") {
      if (!open.pop()) fail(lineNo, 'unexpected "}"');
      continue;
    }

    const current = open.at(-1)?.node;
    const readBlock = current ? undefined : readerFor(BLOCK_LINES, line);
    if (readBlock) {
      index = readBlock(doc, lines, index);
      continue;
    }

    if (line.endsWith("{")) {
      const node = parseNodeHeader(line.slice(0, -1).trim(), lineNo);
      (current?.children ?? doc.root).push(node);
      open.push({ node, lineNo });
      continue;
    }

    const head = line.split(/\s+/, 1)[0];
    // Inside of a block these are properties too, so a line without a brace is no broken header.
    const isProperty = current && (head === "text" || head === "icon" || head === "image");
    if (isNodeType(head) && !isProperty) fail(lineNo, `expected "{" at the end of the "${head}" header`);

    if (current) {
      parseProperty(current, line, lineNo, partLines);
      continue;
    }
    const readSetting = readerFor(SETTING_LINES, line) ?? fail(lineNo, `unexpected line "${line}"`);
    readSetting(doc, line.slice(head.length).trim(), lineNo);
  }

  const unclosed = open.at(-1);
  if (unclosed) fail(unclosed.lineNo, 'unclosed block - missing "}"');
  fillInstances(doc, partLines);
  return doc;
}

/** Draws the copies of components, which the file only describes by their differences. */
function fillInstances(doc: DesignDoc, partLines: PartLines): void {
  const masters = mastersOf(doc);
  if (masters.size === 0) return;
  const done = new Set<DesignNode>();
  const fill = (node: DesignNode): void => {
    if (done.has(node)) return;
    done.add(node);
    const master = masters.get(node.instance ?? "");
    if (!master) {
      node.children.forEach(fill);
      return;
    }
    fill(master);
    if (node.children.length > 0) linkInstance(master, node);
    else {
      const { w, h } = node;
      rebuildInstance(master, node, new Map(), { w: master.w, h: master.h });
      const keys = new Map([...partKeys(master)].map(([key, part]) => [key, part.id]));
      const parts = new Map<string, DesignNode>([["", node]]);
      const visit = (nodes: DesignNode[]): void => {
        for (const child of nodes) {
          parts.set(child.part!, child);
          visit(child.children);
        }
      };
      visit(node.children);
      for (const { key, line, lineNo } of partLines.get(node) ?? []) {
        const target = parts.get(key === "" ? "" : (keys.get(key) ?? "?"));
        if (target) parseProperty(target, line, lineNo, partLines);
      }
      if (w !== master.w || h !== master.h) rebuildInstance(master, node, overridesOf(master, node), { w, h });
    }
  };
  doc.root.forEach(fill);
}
