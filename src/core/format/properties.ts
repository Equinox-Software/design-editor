// Reads the lines that describe one layer.

import { createNode, type DesignNode } from "../design/model.ts";
import { LAYOUT_LINES } from "./layout-lines.ts";
import { LOOK_LINES } from "./look-lines.ts";
import { type ReadLine, splitLine } from "./property-line.ts";
import { ROLE_LINES } from "./role-lines.ts";
import { parseNumber, readQuoted } from "./text.ts";
import { TEXT_LINES } from "./text-lines.ts";
import { fail, isNodeType } from "./words.ts";

export function parseNodeHeader(header: string, lineNo: number): DesignNode {
  const space = header.search(/\s/);
  const typeWord = space < 0 ? header : header.slice(0, space);
  if (!isNodeType(typeWord)) fail(lineNo, `unknown node type "${typeWord}"`);
  const rest = space < 0 ? "" : header.slice(space + 1).trim();
  if (!rest.startsWith('"')) fail(lineNo, `expected a quoted name after "${typeWord}"`);
  const name = readQuoted(rest, 0, lineNo);
  const tail = rest.slice(name.end).trim();
  const coords = tail === "" ? [] : tail.split(/\s+/);
  if (coords.length !== 0 && coords.length !== 4) {
    fail(lineNo, `expected 0 or 4 numbers for x y w h, got ${coords.length}`);
  }
  const [x, y, w, h] = coords.map((coord) => parseNumber(coord, lineNo));
  const node = createNode(typeWord, {
    name: name.value,
    ...(coords.length === 4 ? { x, y, w, h } : {}),
  });
  // For text layers the quoted string is both the layer name and the content.
  if (typeWord === "text") node.text = name.value;
  return node;
}

/** What copies of components set on their parts, applied once all main versions are known. */
export type PartLines = Map<DesignNode, Array<{ key: string; line: string; lineNo: number }>>;

const READERS: ReadonlyMap<string, ReadLine> = new Map(Object.entries({ ...LOOK_LINES, ...LAYOUT_LINES, ...TEXT_LINES, ...ROLE_LINES }));

/** Reads one line of a layer. Unknown properties are ignored for forward compatibility. */
export function parseProperty(node: DesignNode, text: string, lineNo: number, partLines: PartLines): void {
  const line = splitLine(text, lineNo);
  if (line.key !== "set") {
    READERS.get(line.key)?.(node, line);
    return;
  }
  const part = readQuoted(line.rest, 0, lineNo);
  partLines.set(node, [...(partLines.get(node) ?? []), { key: part.value, line: line.rest.slice(part.end).trim(), lineNo }]);
}
