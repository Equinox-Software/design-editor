// Reads a .slate file. It throws on a malformed one and names the line.

import type { DesignDoc, DesignNode, LibraryData } from "../design/model.ts";
import { fillInstances, type LayerLines } from "./copy-lines.ts";
import { BLOCK_LINES, readerFor, SETTING_LINES } from "./document-lines.ts";
import { parseNodeHeader, parseProperty } from "./properties.ts";
import { keepUnknown, wordOf } from "./unknown-lines.ts";
import { fail, isNodeType } from "./words.ts";

/** A layer whose block is not closed yet. */
interface OpenLayer {
  node: DesignNode;
  lineNo: number;
  /** The last line of it that Slate knows. */
  after?: string;
}

/** Reads a line about a layer. One Slate does not know stays on the layer as it is. */
function readLayerLine(open: OpenLayer, text: string, line: number, layerLines: LayerLines): void {
  const { node, after } = open;
  const place = { text, line, after, layers: node.children.length };
  if (wordOf(text) !== "set" && !parseProperty(node, text, line)) return keepUnknown(node, place);
  open.after = text;
  const lines = layerLines.get(node);
  if (lines) lines.push(place);
  else layerLines.set(node, [place]);
}

/** Parses a whole .slate document. Throws on malformed input, naming the line. */
export function parseDesign(source: string, options: { library?: LibraryData } = {}): DesignDoc {
  const lines = source.split(/\r?\n/);
  const doc: DesignDoc = { name: "Untitled", tokens: {}, root: [] };
  if (options.library) doc.library = options.library;
  /** Innermost last. */
  const open: OpenLayer[] = [];
  const layerLines: LayerLines = new Map();

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const line = lines[index].trim();
    if (line === "" || line.startsWith("#")) continue;

    if (line === "}") {
      if (!open.pop()) fail(lineNo, 'unexpected "}"');
      continue;
    }

    const current = open.at(-1);
    const readBlock = current ? undefined : readerFor(BLOCK_LINES, line);
    if (readBlock) {
      index = readBlock(doc, lines, index);
      continue;
    }

    if (line.endsWith("{")) {
      const node = parseNodeHeader(line.slice(0, -1).trim(), lineNo);
      (current?.node.children ?? doc.root).push(node);
      open.push({ node, lineNo });
      continue;
    }

    const head = wordOf(line);
    // Inside of a block these are properties too, so a line without a brace is no broken header.
    const isProperty = current && (head === "text" || head === "icon" || head === "image");
    if (isNodeType(head) && !isProperty) fail(lineNo, `expected "{" at the end of the "${head}" header`);

    if (current) {
      readLayerLine(current, line, lineNo, layerLines);
      continue;
    }
    const readSetting = readerFor(SETTING_LINES, line) ?? fail(lineNo, `unexpected line "${line}"`);
    readSetting(doc, line.slice(head.length).trim(), lineNo);
  }

  const unclosed = open.at(-1);
  if (unclosed) fail(unclosed.lineNo, 'unclosed block - missing "}"');
  fillInstances(doc, layerLines);
  return doc;
}
