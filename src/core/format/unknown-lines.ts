// Keeps the lines a block has beside the ones Slate knows, and puts them back where they were.

import type { UnknownLine } from "../design/model.ts";

export const wordOf = (line: string): string => line.split(/\s/, 1)[0];

export function keepUnknown(block: { unknown?: UnknownLine[] }, { after, layers, ...line }: UnknownLine): void {
  (block.unknown ??= []).push({ ...line, ...(after === undefined ? {} : { after }), ...(layers ? { layers } : {}) });
}

/** The index a line stood behind: that of the same line, else of the last one about the same property. */
function anchorOf({ after }: UnknownLine, lines: readonly string[]): number {
  if (after === undefined) return -1;
  const same = lines.lastIndexOf(after);
  if (same >= 0) return same;
  const alike = lines.findLastIndex((line) => wordOf(line) === wordOf(after));
  return alike >= 0 ? alike : lines.length - 1;
}

/** The lines of a block together with its unknown ones, each behind the line it followed. */
export function withUnknown(lines: readonly string[], unknown: readonly UnknownLine[] = []): string[] {
  if (unknown.length === 0) return [...lines];
  const behind = Map.groupBy(unknown, (line) => anchorOf(line, lines));
  const textsBehind = (index: number): string[] => behind.get(index)?.map(({ text }) => text) ?? [];
  return [...textsBehind(-1), ...lines.flatMap((line, index) => [line, ...textsBehind(index)])];
}
