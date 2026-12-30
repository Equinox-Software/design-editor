// Finds and replaces in a text.

import type { Selection } from "./text-edit.ts";

export interface FindOptions {
  isCase: boolean;
  isRegex: boolean;
}

const MAX_MATCHES = 20_000;

/** The pattern to search for; throws when it is not a valid one. */
function findPattern(query: string, { isCase, isRegex }: FindOptions): RegExp {
  return new RegExp(isRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), `gm${isCase ? "" : "i"}`);
}

export function findMatches(text: string, query: string, options: FindOptions): Selection[] {
  if (!query) return [];
  const found: Selection[] = [];
  for (const match of text.matchAll(findPattern(query, options))) {
    if (match[0] === "") continue;
    found.push({ start: match.index, end: match.index + match[0].length });
    if (found.length >= MAX_MATCHES) break;
  }
  return found;
}

/** What takes the place of a match; "$1" stands for a group only in a pattern. */
export function replacementFor(text: string, match: Selection, query: string, replacement: string, options: FindOptions): string {
  if (!options.isRegex) return replacement;
  // Run on the whole text, so that a look at what is around the match still works.
  const pattern = new RegExp(findPattern(query, options).source, `y${options.isCase ? "" : "i"}m`);
  pattern.lastIndex = match.start;
  const groups = pattern.exec(text);
  return groups
    ? replacement.replace(/\$(\d|&|\$)/g, (_, what: string) => (what === "$" ? "$" : what === "&" ? groups[0] : (groups[Number(what)] ?? "")))
    : replacement;
}

export function replaceMatches(text: string, matches: Selection[], query: string, replacement: string, options: FindOptions): string {
  const parts: string[] = [];
  let end = 0;
  for (const match of matches) {
    parts.push(text.slice(end, match.start), replacementFor(text, match, query, replacement, options));
    end = match.end;
  }
  return parts.join("") + text.slice(end);
}
