// Reads the lines beside the layers: names, colors, languages, schemas, comments and the like.

import { IMAGE_URL } from "../design/image-embed.ts";
import type { DesignDoc } from "../design/model.ts";
import { parseDataSchema, parseStory, parseTranslations, parseUiModule } from "./blocks.ts";
import { parseComment } from "./comment-block.ts";
import { LANGUAGE } from "./i18n.ts";
import { parseNumber, readQuoted, readRequirement } from "./text.ts";
import { fail } from "./words.ts";

/** Reads a block that starts at a line; returns the line it ends on. */
type ReadBlock = (doc: DesignDoc, lines: readonly string[], index: number) => number;

/** Reads what follows the word a line starts with. */
type ReadSetting = (doc: DesignDoc, rest: string, lineNo: number) => void;

const oneLine =
  (read: ReadSetting): ReadBlock =>
  (doc, lines, index) => {
    const line = lines[index].trim();
    read(doc, line.slice(line.indexOf(" ")).trim(), index + 1);
    return index;
  };

/** Lines whose text may end in a brace, so they are read before the headers of layers. */
export const BLOCK_LINES: Record<string, ReadBlock> = {
  "jf-messages": oneLine((doc, rest, lineNo) => {
    try {
      doc.jsonforms = { ...doc.jsonforms, messages: JSON.parse(rest) as Record<string, string> };
    } catch {
      fail(lineNo, "jf-messages expects valid JSON");
    }
  }),
  "jf-module": oneLine((doc, rest, lineNo) => {
    doc.jsonforms = { ...doc.jsonforms, module: parseUiModule(rest, lineNo) };
  }),
  "jf-data": parseDataSchema,
  language: oneLine((doc, language, lineNo) => {
    if (!LANGUAGE.test(language)) fail(lineNo, "language expects a language such as de or de_AT");
    doc.i18n = { language, texts: doc.i18n?.texts ?? {} };
  }),
  translations: parseTranslations,
  "image-data": oneLine((doc, rest, lineNo) => {
    const name = readQuoted(rest, 0, lineNo);
    const url = rest.slice(name.end).trim();
    if (!IMAGE_URL.test(url)) fail(lineNo, 'image-data expects a name and a picture, e.g. image-data "logo.png" data:image/png;base64,...');
    doc.images = { ...doc.images, [name.value]: url };
  }),
  comment: parseComment,
  requirement: oneLine((doc, rest, lineNo) => {
    const requirement = readRequirement(rest, lineNo);
    if (doc.requirements?.some(({ id }) => id === requirement.id)) fail(lineNo, `there is already a requirement "${requirement.id}"`);
    (doc.requirements ??= []).push(requirement);
  }),
  story: parseStory,
};

export const SETTING_LINES: Record<string, ReadSetting> = {
  name: (doc, rest, lineNo) => {
    doc.name = readQuoted(rest, 0, lineNo).value;
  },
  use: (doc, rest, lineNo) => {
    const path = readQuoted(rest, 0, lineNo).value.trim();
    if (!path) fail(lineNo, "use expects a relative file path");
    if (!doc.uses?.includes(path)) (doc.uses ??= []).push(path);
  },
  token: (doc, rest, lineNo) => {
    const space = rest.search(/\s/);
    if (space < 0) fail(lineNo, "expected a token name and a value");
    doc.tokens[rest.slice(0, space)] = rest.slice(space + 1).trim();
  },
  guide: (doc, rest, lineNo) => {
    const parts = rest.split(/\s+/).filter(Boolean);
    if (parts.length !== 2 || (parts[0] !== "x" && parts[0] !== "y")) fail(lineNo, 'guide expects x|y and a position, e.g. "guide x 240"');
    (doc.guides ??= []).push({ id: `g${doc.guides?.length ?? 0}`, axis: parts[0], at: parseNumber(parts[1], lineNo) });
  },
};

/** These say themselves what is missing when nothing follows them. */
const MAY_BE_BARE = new Set(["jf-data", "comment", ...Object.keys(SETTING_LINES)]);

export function readerFor<Read>(readers: Record<string, Read>, line: string): Read | undefined {
  const [word] = line.split(" ", 1);
  const isBare = word === line && !MAY_BE_BARE.has(word);
  return !isBare && Object.hasOwn(readers, word) ? readers[word] : undefined;
}
