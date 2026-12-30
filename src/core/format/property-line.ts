// The pieces that lines describing a layer are made of.

import type { DesignNode } from "../design/model.ts";
import { parseNumber, readQuoted } from "./text.ts";
import { fail } from "./words.ts";

export interface PropertyLine {
  key: string;
  /** What follows the key. */
  rest: string;
  lineNo: number;
}

/** Reads one line into the layer it describes. */
export type ReadLine = (node: DesignNode, line: PropertyLine) => void;

export function splitLine(line: string, lineNo: number): PropertyLine {
  const space = line.search(/\s/);
  return space < 0 ? { key: line, rest: "", lineNo } : { key: line.slice(0, space), rest: line.slice(space + 1).trim(), lineNo };
}

export const wordsOf = ({ rest }: PropertyLine): string[] => rest.split(/\s+/).filter(Boolean);

export function valueOf({ key, rest, lineNo }: PropertyLine): string {
  return rest === "" ? fail(lineNo, `expected a value after "${key}"`) : rest;
}

export const numberOf = (line: PropertyLine): number => parseNumber(valueOf(line), line.lineNo);

export const quotedOf = ({ rest, lineNo }: PropertyLine): string => readQuoted(rest, 0, lineNo).value;

export function jsonOf({ rest, lineNo }: PropertyLine, expected: string): unknown {
  try {
    return JSON.parse(rest);
  } catch {
    return fail(lineNo, expected);
  }
}

export function jsonListOf(line: PropertyLine, expected: string): unknown[] {
  const value = jsonOf(line, expected);
  return Array.isArray(value) ? value : fail(line.lineNo, expected);
}
