// Lines of the file that have no effect: a misspelled property, one of a newer Slate, or one that does not belong there.

import { partKeys } from "../components/component-properties.ts";
import { mastersOf } from "../components/instances.ts";
import type { DesignDoc, DesignNode, UnknownLine } from "../design/model.ts";
import { walkNodes } from "../design/tree.ts";
import { didYouMean } from "../format/closest-word.ts";
import { isSettable, partLineOf } from "../format/copy-lines.ts";
import { STORY_WORDS } from "../format/text.ts";
import { wordOf } from "../format/unknown-lines.ts";
import { PART_WORDS, SLATE_PROPERTIES } from "../format/words.ts";
import { addFinding, type CheckRun } from "./check-run.ts";

const isProperty = (word: string): boolean => Object.hasOwn(SLATE_PROPERTIES, word);
const unknownProperty = (word: string): string => `"${word}" is no property${didYouMean(word, Object.keys(SLATE_PROPERTIES))}`;

/** Why a line that sets something on a part of a copy has no effect. */
function reasonOfPartLine({ text, line }: UnknownLine, node: DesignNode, master: DesignNode | undefined): string {
  if (!node.instance) return '"set" only has an effect in a copy of a component';
  if (!master) return `there is no component "${node.instance}"`;
  const part = partLineOf(text, line)!;
  const word = wordOf(part.change);
  const keys = partKeys(master);
  if (part.key !== "" && !keys.has(part.key)) return `"${node.instance}" has no part "${part.key}"${didYouMean(part.key, keys.keys())}`;
  if (!isProperty(word)) return unknownProperty(word);
  return isSettable(part) ? "the copy has layers of its own" : `"${word}" cannot be set on a part of a copy`;
}

function reasonOf(line: UnknownLine, node: DesignNode, master: DesignNode | undefined): string {
  const word = wordOf(line.text);
  if (word === "set") return reasonOfPartLine(line, node, master);
  if (!isProperty(word)) return unknownProperty(word);
  return `a copy takes "${word}" from its component${PART_WORDS.has(word) ? ` - write set "" ${line.text}` : ""}`;
}

/** The lines of a layer to report. All that a missing component causes count as one. */
function reportedLines({ unknown = [], instance }: DesignNode, isMissing: boolean, hasMissingLibrary: boolean): UnknownLine[] {
  if (!instance || !isMissing) return unknown;
  const ofParts = unknown.filter(({ text }) => wordOf(text) === "set");
  const others = unknown.filter((line) => !ofParts.includes(line));
  return hasMissingLibrary ? others : [...others, ...ofParts.slice(0, 1)];
}

/** What is wrong with each unknown line of a design, in the order of the layers. */
function unknownLinesOf(doc: DesignDoc): Array<{ where: string; line: number; reason: string; node?: DesignNode }> {
  const found: ReturnType<typeof unknownLinesOf> = [];
  const hasMissingLibrary = (doc.library?.errors.length ?? 0) > 0;
  let masters: Map<string, DesignNode> | undefined;
  walkNodes(doc.root, (node) => {
    if (!node.unknown) return;
    masters ??= mastersOf(doc);
    const master = masters.get(node.instance ?? "");
    for (const line of reportedLines(node, !master, hasMissingLibrary))
      found.push({ where: `"${node.name}"`, line: line.line, reason: reasonOf(line, node, master), node });
  });
  for (const { name, unknown = [] } of doc.stories ?? [])
    for (const { text, line } of unknown)
      found.push({ where: `Story "${name}"`, line, reason: `"${wordOf(text)}" is no line of a story${didYouMean(wordOf(text), Object.keys(STORY_WORDS))}` });
  return found;
}

export function checkUnknownLines(run: CheckRun): void {
  for (const { where, line, reason, node } of unknownLinesOf(run.doc))
    addFinding(run, "Layout", "warning", `${where}, line ${line} has no effect: ${reason}`, node?.id, {
      ...(node ? { layer: node.name } : {}),
      value: `line ${line}`,
    });
}

/** The unknown lines as text for a terminal or an agent, each with its place. */
export const unknownLineTexts = (doc: DesignDoc): string[] =>
  unknownLinesOf(doc).map(({ where, line, reason }) => `line ${line} in ${where} has no effect: ${reason}`);
