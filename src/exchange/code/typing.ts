// The small edits typing in a code field needs: indentation, pairs, comments and moved lines.

import { PAIRS, type Selection, type Edit, indentOf, lineStart, INDENT, lineEnd } from "./text-edit.ts";

const CLOSERS = new Set(Object.values(PAIRS));

/** A new line, as far in as the text around it wants it. */
export function newLine(text: string, { start, end }: Selection): Edit {
  const indent = indentOf(text.slice(lineStart(text, start), start));
  const before = text.slice(lineStart(text, start), start).trimEnd().at(-1) ?? "";
  const isOpening = "{[(".includes(before) && before !== "";
  const inner = isOpening ? indent + INDENT : indent;
  const isBetween = isOpening && text[end] === PAIRS[before];
  const insert = `\n${inner}${isBetween ? `\n${indent}` : ""}`;
  const caret = start + 1 + inner.length;
  return { from: start, to: end, insert, start: caret, end: caret };
}

/** What typing a character does beyond inserting it; null for nothing special. */
export function typeCharacter(text: string, { start, end }: Selection, char: string): Edit | null {
  const next = text[end] ?? "";
  const before = text.slice(lineStart(text, start), start);
  if (start === end && CLOSERS.has(char) && next === char && (char !== '"' || !/\\$/.test(before)))
    return { from: start, to: start, insert: "", start: start + 1, end: start + 1 };
  if (start === end && char === "}" && before.length >= INDENT.length && before.trim() === "") {
    const caret = start - INDENT.length + 1;
    return { from: start - INDENT.length, to: end, insert: "}", start: caret, end: caret };
  }
  const close = PAIRS[char];
  if (!close) return null;
  if (start !== end) return { from: start, to: end, insert: char + text.slice(start, end) + close, start: start + 1, end: end + 1 };
  if (next !== "" && !/[\s}\]),:]/.test(next)) return null;
  if (char === '"' && (/[\w\\"]$/.test(before) || (before.match(/(?<!\\)"/g)?.length ?? 0) % 2 === 1)) return null;
  return { from: start, to: end, insert: char + close, start: start + 1, end: start + 1 };
}

/** Deletes both halves of an empty pair. */
export function deletePair(text: string, { start, end }: Selection): Edit | null {
  if (start !== end || start === 0 || PAIRS[text[start - 1]] !== text[start] || text[start] === undefined) return null;
  return { from: start - 1, to: start + 1, insert: "", start: start - 1, end: start - 1 };
}

/** Rewrites the selected lines, keeping them selected. */
function editLines(text: string, { start, end }: Selection, change: (lines: string[]) => string[]): Edit {
  const from = lineStart(text, start);
  // A selection that ends at the start of a line does not mean that line.
  const to = lineEnd(text, end > start && text[end - 1] === "\n" ? end - 1 : end);
  const lines = text.slice(from, to).split("\n");
  const changed = change(lines);
  const insert = changed.join("\n");
  if (start === end) {
    const caret = Math.max(from, start + changed[0].length - lines[0].length);
    return { from, to, insert, start: caret, end: caret };
  }
  return { from, to, insert, start: from, end: from + insert.length };
}

export function indentLines(text: string, selection: Selection, isOut: boolean): Edit {
  if (!isOut && !text.slice(selection.start, selection.end).includes("\n")) {
    const caret = selection.start + INDENT.length;
    return { from: selection.start, to: selection.end, insert: INDENT, start: caret, end: caret };
  }
  return editLines(text, selection, (lines) => lines.map((line) => (isOut ? line.replace(/^(?: {1,2}|\t)/, "") : line && INDENT + line)));
}

/** Turns the selected lines into comments, or back when all of them are. */
export function toggleComment(text: string, selection: Selection, mark: string): Edit {
  return editLines(text, selection, (lines) => {
    const filled = lines.filter((line) => line.trim() !== "");
    if (filled.length > 0 && filled.every((line) => line.trimStart().startsWith(mark)))
      return lines.map((line) => line.replace(new RegExp(`^(\\s*)${mark} ?`), "$1"));
    return lines.map((line) => (line.trim() === "" ? line : line.replace(/^(\s*)/, `$1${mark} `)));
  });
}

/** Moves the selected lines over the one above or below; null at the edge. */
export function moveLines(text: string, { start, end }: Selection, direction: -1 | 1): Edit | null {
  const from = lineStart(text, start);
  const to = lineEnd(text, end);
  const block = text.slice(from, to);
  if (direction < 0) {
    if (from === 0) return null;
    const above = lineStart(text, from - 1);
    const shift = from - above;
    return { from: above, to, insert: `${block}\n${text.slice(above, from - 1)}`, start: start - shift, end: end - shift };
  }
  if (to === text.length) return null;
  const below = lineEnd(text, to + 1);
  const shift = below - to;
  return { from, to: below, insert: `${text.slice(to + 1, below)}\n${block}`, start: start + shift, end: end + shift };
}

/** How far a search for the other bracket looks. */
const MAX_BRACKET_SEARCH = 100_000;

/** The brackets at the caret and their other halves, leaving out those in texts. */
export function matchingBrackets(text: string, caret: number): [number, number] | null {
  const at = [caret - 1, caret].find((index) => "{}[]".includes(text[index] ?? " "));
  if (at === undefined) return null;
  const isInText = (index: number): boolean => ((text.slice(lineStart(text, index), index).match(/(?<!\\)"/g) ?? []).length & 1) === 1;
  if (isInText(at)) return null;
  const isOpen = text[at] === "{" || text[at] === "[";
  const open = text[at] === "{" || text[at] === "}" ? "{" : "[";
  const close = open === "{" ? "}" : "]";
  const step = isOpen ? 1 : -1;
  for (let index = at, depth = 0; index >= 0 && index < text.length && Math.abs(index - at) < MAX_BRACKET_SEARCH; index += step) {
    if ((text[index] !== open && text[index] !== close) || isInText(index)) continue;
    depth += text[index] === open ? step : -step;
    if (depth === 0) return at < index ? [at, index] : [index, at];
  }
  return null;
}
