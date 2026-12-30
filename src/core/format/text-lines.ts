// The lines about the text of a layer and how it is set.

import { readRun } from "./json-values.ts";
import { jsonListOf, numberOf, quotedOf, type ReadLine, valueOf, wordsOf } from "./property-line.ts";
import { parseNumber, readWholeQuoted } from "./text.ts";
import { fail } from "./words.ts";

const readSize: ReadLine = (node, line) => {
  const parts = wordsOf(line);
  if (parts.length === 0 || parts.length > 2) fail(line.lineNo, 'size expects a font size and an optional font weight, e.g. "size 16 600"');
  node.fontSize = parseNumber(parts[0], line.lineNo);
  if (parts[1] !== undefined) node.fontWeight = parseNumber(parts[1], line.lineNo);
};

const readAlign: ReadLine = (node, line) => {
  const value = valueOf(line);
  if (value !== "left" && value !== "center" && value !== "right") fail(line.lineNo, `invalid align "${value}"`);
  node.align = value;
};

const readFontFamily: ReadLine = (node, line) => {
  if (line.rest === "none") delete node.fontFamily;
  else node.fontFamily = line.rest.startsWith('"') ? quotedOf(line) : valueOf(line);
};

const readLineHeight: ReadLine = (node, line) => {
  const value = numberOf(line);
  if (!(value > 0)) fail(line.lineNo, "line-height must be positive");
  node.lineHeight = value;
};

const readRuns: ReadLine = (node, line) => {
  const runs = jsonListOf(line, "runs expects a JSON array of text runs").map((entry) => readRun(entry, (message) => fail(line.lineNo, message)));
  if (runs.length === 0) {
    delete node.runs;
    return;
  }
  node.runs = runs;
  node.text = runs.map((run) => run.text).join("");
};

export const TEXT_LINES: Record<string, ReadLine> = {
  text: (node, { rest, lineNo }) => void (node.text = readWholeQuoted(rest, lineNo)),
  runs: readRuns,
  key: (node, line) => void (node.textKey = quotedOf(line)),
  size: readSize,
  color: (node, line) => void (node.textColor = valueOf(line)),
  align: readAlign,
  "font-family": readFontFamily,
  "line-height": readLineHeight,
  "letter-spacing": (node, line) => void (node.letterSpacing = numberOf(line)),
};
