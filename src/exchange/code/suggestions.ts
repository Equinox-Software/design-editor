// What a code field suggests at the caret.

import { lineStart } from "./text-edit.ts";
import { slateLines, LAYERS } from "./slate-text.ts";
import { STORY_WORDS } from "../../core/format/text.ts";
import { SLATE_PROPERTIES } from "../../core/format/words.ts";

export interface Suggestion {
  label: string;
  /** What is typed for it, when that is more than the label. */
  insert?: string;
  hint?: string;
}

export interface Suggestions {
  /** Where the word starts that a suggestion replaces. */
  from: number;
  items: Suggestion[];
}

/** What is typed so far, and what could stand there; null for nothing to suggest. */
interface Typed {
  typed: string;
  items: Suggestion[] | null;
}

const MAX_SUGGESTIONS = 40;

function matching(items: Suggestion[], typed: string): Suggestion[] {
  const wanted = typed.toLowerCase();
  const fits = items.filter(({ label }) => label.toLowerCase().includes(wanted) && label !== typed);
  return fits.sort((a, b) => Number(b.label.toLowerCase().startsWith(wanted)) - Number(a.label.toLowerCase().startsWith(wanted))).slice(0, MAX_SUGGESTIONS);
}

const unique = (values: Iterable<string>): Suggestion[] => [...new Set(values)].map((label) => ({ label }));

/** The names of tokens after an "@". */
function suggestTokens(text: string, line: string): Typed | null {
  const typed = /@[\w./-]*$/.exec(line)?.[0];
  if (typed === undefined) return null;
  return { typed, items: Array.from(text.matchAll(/^token[ \t]+(\S+)[ \t]+(\S+)/gm), ([, name, value]) => ({ label: `@${name}`, hint: value })) };
}

/** Names of screens, states and components of the design within quotes. */
function suggestNames(text: string, line: string): Typed | null {
  const quoted = /^\s*(?:set\s+"(?:[^"\\]|\\.)*"\s+)?(link|or|step|instance|state|screen)\s+(?:.*\s)?"([^"]*)$/.exec(line);
  if (!quoted) return null;
  const [, property, typed] = quoted;
  // What people do and expect is their own text, not a name to pick.
  if (/ (?:when|do|expect) "[^"]*$/.test(line)) return { typed, items: null };
  const word = property === "state" || / state "[^"]*$/.test(line) ? "state" : property === "instance" ? "master" : "screen";
  const names = text.matchAll(new RegExp(`^\\s*${word}\\s+"((?:[^"\\\\]|\\\\.)*)"`, "gm"));
  return { typed, items: unique(Array.from(names, ([, name]) => name)) };
}

const hinted = (words: Record<string, { hint?: string }>): Suggestion[] => Object.entries(words).map(([label, { hint }]) => ({ label, hint }));

const LAYER_WORDS = LAYERS.map((label): Suggestion => ({ label, insert: `${label} "`, hint: "layer" }));
const TOP_WORDS: Suggestion[] = [
  ...LAYER_WORDS,
  { label: "story", insert: 'story "', hint: "what somebody wants to get done" },
  { label: "requirement", insert: 'requirement "R-', hint: "what the design has to do" },
  { label: "token", hint: "a color with a name" },
  { label: "name", hint: "of the design" },
  { label: "use", hint: '"file" to share tokens and components from' },
  { label: "guide", hint: "x or y and a position" },
];
const INNER_WORDS = [...hinted(SLATE_PROPERTIES), ...LAYER_WORDS.filter(({ label }) => !Object.hasOwn(SLATE_PROPERTIES, label))];

/** The first word of a line, by what the line is in. */
function suggestWords(before: string, line: string): Typed | null {
  const first = /^(\s*)([a-z-]*)$/.exec(line);
  if (!first) return null;
  const [, indent, typed] = first;
  if (indent === "") return { typed, items: TOP_WORDS };
  const isInStory = [...slateLines(before)].at(-1)?.part === "story";
  return { typed, items: isInStory ? hinted(STORY_WORDS) : INNER_WORDS };
}

/** The values a property can have. */
function suggestValues(line: string): Typed | null {
  const [, property, typed] = /^\s*(?:set\s+"(?:[^"\\]|\\.)*"\s+)?([a-z-]+)\s+(?:.*\s)?([\w-]*)$/.exec(line) ?? [];
  const values = property && Object.hasOwn(SLATE_PROPERTIES, property) ? SLATE_PROPERTIES[property].values : undefined;
  return values ? { typed, items: unique(values) } : null;
}

export function suggestSlate(text: string, caret: number): Suggestions | null {
  const before = text.slice(0, caret);
  const line = before.slice(lineStart(text, caret));
  if (line.trimStart().startsWith("#")) return null;
  const found = suggestTokens(text, line) ?? suggestNames(text, line) ?? suggestWords(before, line) ?? suggestValues(line);
  return found?.items ? { from: caret - found.typed.length, items: matching(found.items, found.typed) } : null;
}

/** Suggests values by the key they belong to. */
export function suggestJson(text: string, caret: number, values: Record<string, Suggestion[]>): Suggestions | null {
  const value = /"((?:[^"\\]|\\.)*)"\s*:\s*"([^"]*)$/.exec(text.slice(lineStart(text, caret), caret));
  if (!value || !Object.hasOwn(values, value[1])) return null;
  return { from: caret - value[2].length, items: matching(values[value[1]], value[2]) };
}
