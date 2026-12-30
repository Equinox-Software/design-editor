// Finds what keeps a .slate text from being read, and what it would silently ignore.

import { type Problem, MAX_PROBLEMS, withLines } from "./problems.ts";
import { type Selection, indentOf } from "./text-edit.ts";
import { parseDesign } from "../../core/format/parse.ts";
import { LAYERS, slateLines } from "./slate-text.ts";
import { SLATE_PROPERTIES } from "../../core/format/words.ts";

/** The known word closest to a misspelled one. */
function closest(word: string, known: Iterable<string>): string | null {
  let best: string | null = null;
  let least = Math.max(1, Math.floor(word.length / 3)) + 1;
  for (const other of known) {
    const distance = editDistance(word, other);
    if (distance < least) [best, least] = [other, distance];
  }
  return best;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1)
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}

const didYouMean = (word: string, known: Iterable<string>): string => {
  const guess = closest(word, known);
  return guess ? ` - did you mean "${guess}"?` : "";
};

/** How long looking for further mistakes may take. */
const CHECK_TIME = 250;

type Found = Omit<Problem, "line">;

/** What a message of the parser is about: the word it quotes, else the whole line. */
function placeIn(line: string, start: number, message: string): Selection {
  const word = /"([^"\s]+)"/.exec(message)?.[1];
  const at = word ? line.indexOf(word) : -1;
  if (word && at >= 0) return { start: start + at, end: start + at + word.length };
  const indent = indentOf(line).length;
  return { start: start + indent, end: start + Math.max(line.trimEnd().length, indent + 1) };
}

/** Everything that keeps a design from being read. */
function findErrors(text: string): Found[] {
  const found: Found[] = [];
  const lines = text.split("\n");
  const starts = [0];
  for (const line of lines) starts.push(starts.at(-1)! + line.length + 1);

  // The parser stops at the first mistake, so each one is taken out to get to the next.
  const rest = [...lines];
  const seen = new Set<number>();
  const start = performance.now();
  while (found.length < MAX_PROBLEMS && performance.now() - start < CHECK_TIME) {
    try {
      parseDesign(rest.join("\n"));
      break;
    } catch (error) {
      const [, number, message] = /^line (\d+): ([^]*)$/.exec(error instanceof Error ? error.message : "") ?? [];
      const index = Number(number) - 1;
      if (!message || seen.has(index)) break;
      seen.add(index);
      const type = /^unknown node type "(.*)"$/.exec(message)?.[1];
      found.push({
        ...placeIn(lines[index], starts[index], message),
        message: message[0].toUpperCase() + message.slice(1) + (type ? didYouMean(type, LAYERS) : ""),
        severity: "error",
      });
      if (message.startsWith("unclosed")) break;
      const bare = lines[index].trim();
      rest[index] = bare.endsWith("{") && !bare.startsWith("jf-data") ? 'frame "" {' : "";
    }
  }
  return found;
}

/** The property at the start of a line within a layer, when the format does not know it. */
function findUnknownWord(line: string, start: number): Found[] {
  const bare = line.trim();
  const own = /^set\s+"(?:[^"\\]|\\.)*"\s+(.*)$/.exec(bare)?.[1] ?? bare;
  const word = own.split(/\s/, 1)[0];
  if (own.endsWith("{") || LAYERS.includes(word) || Object.hasOwn(SLATE_PROPERTIES, word)) return [];
  const at = start + line.lastIndexOf(own);
  const guess = didYouMean(word, Object.keys(SLATE_PROPERTIES));
  return [{ start: at, end: at + word.length, message: `"${word}" is unknown and has no effect${guess}`, severity: "warning" }];
}

function findUnknownTokens(line: string, start: number, tokens: ReadonlySet<string>): Found[] {
  const withoutTexts = line.replace(/"(?:[^"\\]|\\.)*"/g, (quoted) => " ".repeat(quoted.length));
  return Array.from(withoutTexts.matchAll(/@([\w./-]+)/g)).flatMap(({ index, 0: use, 1: name }): Found[] => {
    if (tokens.has(name)) return [];
    const at = start + index;
    return [{ start: at, end: at + use.length, message: `There is no token ${use}${didYouMean(name, tokens)}`, severity: "warning" }];
  });
}

/** Everything that keeps a design from being read, and what it would silently ignore. */
export function checkSlate(text: string): Problem[] {
  const found = findErrors(text);
  const tokens = new Set(Array.from(text.matchAll(/^token[ \t]+(\S+)/gm), ([, name]) => name));
  /** Libraries bring tokens of their own, which this text does not show. */
  const usesLibraries = /^use\s/m.test(text);
  for (const { line, start, part, depth } of slateLines(text)) {
    const bare = line.trim();
    if (part !== "layer" || bare === "" || bare === "}" || bare.startsWith("#")) continue;
    if (depth > 0) found.push(...findUnknownWord(line, start));
    if (!usesLibraries) found.push(...findUnknownTokens(line, start, tokens));
  }
  return withLines(text, found);
}
