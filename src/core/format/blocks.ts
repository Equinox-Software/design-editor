// Reads the blocks beside the layers: data schemas, modules, user stories and translations.

import { type DesignDoc, nextId, type Story, type UiModuleMeta } from "../design/model.ts";
import { LANGUAGE } from "./i18n.ts";
import { braceDepth, readQuoted, readStoryLine } from "./text.ts";
import { keepUnknown } from "./unknown-lines.ts";
import { fail } from "./words.ts";

/** Reads the data schema of the forms, inline or as a block of JSON lines; returns the line it ends on. */
export function parseDataSchema(doc: DesignDoc, lines: readonly string[], index: number): number {
  const lineNo = index + 1;
  const line = lines[index].trim();
  const rest = line.slice("jf-data".length).trim();
  if (rest === "{") {
    // The value runs until a lone `}` at the block's own depth, which is
    // the delimiter - braces inside the JSON keep the depth above one.
    const raw: string[] = [];
    let depth = 1;
    let end = index;
    let closed = false;
    while (end + 1 < lines.length) {
      end += 1;
      const chunk = lines[end];
      if (chunk.trim() === "}" && depth === 1) {
        closed = true;
        break;
      }
      raw.push(chunk);
      depth = braceDepth(chunk, depth);
    }
    if (!closed) fail(lineNo, 'unclosed jf-data block - missing "}"');
    try {
      doc.jsonforms = { ...doc.jsonforms, dataSchema: JSON.parse(raw.join("\n")) };
    } catch {
      fail(lineNo, "jf-data block is not valid JSON");
    }
    return end;
  }
  if (rest === "") fail(lineNo, "jf-data expects a JSON value");
  try {
    doc.jsonforms = { ...doc.jsonforms, dataSchema: JSON.parse(rest) };
  } catch {
    fail(lineNo, "jf-data expects valid JSON");
  }
  return index;
}

/** Reads what a server-driven module holds besides its data schema and pages. */
export function parseUiModule(json: string, lineNo: number): UiModuleMeta {
  let value: Partial<UiModuleMeta> | null = null;
  try {
    value = JSON.parse(json) as Partial<UiModuleMeta> | null;
  } catch {
    fail(lineNo, "jf-module expects valid JSON");
  }
  if (typeof value?.formatVersion !== "number" || typeof value.navigation?.type !== "string") {
    fail(lineNo, 'jf-module expects a formatVersion and the navigation, e.g. {"formatVersion":1,"navigation":{"type":"Categorization"}}');
  }
  return value as UiModuleMeta;
}

/** Reads a user story; returns the line it ends on. */
export function parseStory(doc: DesignDoc, lines: readonly string[], index: number): number {
  const lineNo = index + 1;
  const line = lines[index].trim();
  if (!line.endsWith("{")) fail(lineNo, 'expected "{" at the end of the story header');
  const story: Story = { id: nextId(), name: readQuoted(line.slice("story".length, -1).trim(), 0, lineNo).value, steps: [] };
  let after: string | undefined;
  for (index += 1; index < lines.length && lines[index].trim() !== "}"; index += 1) {
    const inner = lines[index].trim();
    if (inner === "" || inner.startsWith("#")) continue;
    if (readStoryLine(story, inner, index + 1)) after = inner;
    else keepUnknown(story, { text: inner, line: index + 1, after });
  }
  if (index >= lines.length) fail(lineNo, 'unclosed story block - missing "}"');
  (doc.stories ??= []).push(story);
  return index;
}

/** Reads the texts of one language, a key and a text on each line; returns the line it ends on. */
export function parseTranslations(doc: DesignDoc, lines: readonly string[], index: number): number {
  const lineNo = index + 1;
  const language = /^translations (\S+) \{$/.exec(lines[index].trim())?.[1];
  if (!language || !LANGUAGE.test(language)) fail(lineNo, "translations expects a language, e.g. translations de {");
  const texts: Record<string, string> = {};
  let end = index + 1;
  for (; lines[end]?.trim() !== "}"; end += 1) {
    if (end >= lines.length) fail(lineNo, 'unclosed translations - missing "}"');
    const entry = lines[end].trim();
    if (entry === "" || entry.startsWith("#")) continue;
    const key = readQuoted(entry, 0, end + 1);
    texts[key.value] = readQuoted(entry.slice(key.end).trim(), 0, end + 1).value;
  }
  doc.i18n = { language: doc.i18n?.language ?? "en", texts: { ...doc.i18n?.texts, [language]: texts } };
  return end;
}
