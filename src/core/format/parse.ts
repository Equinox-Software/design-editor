// Reads a .slate file. It throws on a malformed one and names the line.

import { LANGUAGE } from "./i18n.ts";
import { linkInstance, mastersOf, overridesOf, rebuildInstance } from "../components/instances.ts";
import type { DesignDoc, DesignNode, LibraryData } from "../design/model.ts";
import { parseComment, parseDataSchema, parseStory, parseTranslations, parseUiModule } from "./blocks.ts";
import { parseNodeHeader, parseProperty, type PartLines } from "./properties.ts";
import { parseNumber, readQuoted, readRequirement } from "./text.ts";
import { fail, isNodeType } from "./words.ts";
import { IMAGE_URL } from "../design/image-embed.ts";
import { partKeys } from "../components/component-properties.ts";

/** Parses a whole .slate document. Throws on malformed input, naming the line. */
export function parseDesign(source: string, options: { library?: LibraryData } = {}): DesignDoc {
  const lines = source.split(/\r?\n/);
  const doc: DesignDoc = { name: "Untitled", tokens: {}, root: [] };
  if (options.library) doc.library = options.library;
  // Nodes whose block is still open, innermost last, plus the line each opened on.
  const stack: DesignNode[] = [];
  const openLines: number[] = [];
  const partLines: PartLines = new Map();

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const line = lines[index].trim();
    if (line === "" || line.startsWith("#")) continue;

    if (line === "}") {
      if (stack.length === 0) fail(lineNo, 'unexpected "}"');
      stack.pop();
      openLines.pop();
      continue;
    }

    const current = stack.at(-1) ?? null;

    if (current === null && line.startsWith("jf-messages ")) {
      try {
        doc.jsonforms = { ...doc.jsonforms, messages: JSON.parse(line.slice("jf-messages ".length)) as Record<string, string> };
      } catch {
        fail(lineNo, "jf-messages expects valid JSON");
      }
      continue;
    }

    if (current === null && line.startsWith("jf-module ")) {
      doc.jsonforms = { ...doc.jsonforms, module: parseUiModule(line.slice("jf-module ".length), lineNo) };
      continue;
    }

    if (current === null && line.startsWith("language ")) {
      const language = line.slice("language ".length).trim();
      if (!LANGUAGE.test(language)) fail(lineNo, "language expects a language such as de or de_AT");
      doc.i18n = { language, texts: doc.i18n?.texts ?? {} };
      continue;
    }

    if (current === null && line.startsWith("translations ")) {
      index = parseTranslations(doc, lines, index);
      continue;
    }

    if (current === null && line.startsWith("image-data ")) {
      const rest = line.slice("image-data ".length).trim();
      const name = readQuoted(rest, 0, lineNo);
      const url = rest.slice(name.end).trim();
      if (!IMAGE_URL.test(url)) fail(lineNo, 'image-data expects a name and a picture, e.g. image-data "logo.png" data:image/png;base64,...');
      doc.images = { ...doc.images, [name.value]: url };
      continue;
    }

    if (current === null && (line === "jf-data" || line.startsWith("jf-data "))) {
      index = parseDataSchema(doc, lines, index);
      continue;
    }

    if (current === null && (line === "comment" || line.startsWith("comment "))) {
      index = parseComment(doc, lines, index);
      continue;
    }

    if (current === null && line.startsWith("requirement ")) {
      const requirement = readRequirement(line.slice("requirement ".length).trim(), lineNo);
      if (doc.requirements?.some(({ id }) => id === requirement.id)) fail(lineNo, `there is already a requirement "${requirement.id}"`);
      (doc.requirements ??= []).push(requirement);
      continue;
    }

    if (current === null && line.startsWith("story ")) {
      index = parseStory(doc, lines, index);
      continue;
    }

    if (line.endsWith("{")) {
      const node = parseNodeHeader(line.slice(0, -1).trim(), lineNo);
      if (current) current.children.push(node);
      else doc.root.push(node);
      stack.push(node);
      openLines.push(lineNo);
      continue;
    }

    const head = line.split(/\s+/, 1)[0];
    // `text` and `icon` are both node types and property keywords, so inside a
    // block a `text "..."` or `icon mui ...` line without a brace is a property,
    // not a broken header.
    if (isNodeType(head) && (current === null || (head !== "text" && head !== "icon" && head !== "image"))) {
      fail(lineNo, `expected "{" at the end of the "${head}" header`);
    }

    if (current) {
      parseProperty(current, line, lineNo, partLines);
      continue;
    }

    if (line === "name" || line.startsWith("name ")) {
      doc.name = readQuoted(line.slice("name".length).trim(), 0, lineNo).value;
      continue;
    }

    if (line === "use" || line.startsWith("use ")) {
      const spec = readQuoted(line.slice("use".length).trim(), 0, lineNo).value.trim();
      if (!spec) fail(lineNo, "use expects a relative file path");
      if (!doc.uses?.includes(spec)) (doc.uses ??= []).push(spec);
      continue;
    }

    if (line === "token" || line.startsWith("token ")) {
      const rest = line.slice("token".length).trim();
      const space = rest.search(/\s/);
      if (space < 0) fail(lineNo, "expected a token name and a value");
      doc.tokens[rest.slice(0, space)] = rest.slice(space + 1).trim();
      continue;
    }

    if (line === "guide" || line.startsWith("guide ")) {
      const parts = line.slice("guide".length).trim().split(/\s+/).filter(Boolean);
      if (parts.length !== 2 || (parts[0] !== "x" && parts[0] !== "y")) fail(lineNo, 'guide expects x|y and a position, e.g. "guide x 240"');
      (doc.guides ??= []).push({ id: `g${doc.guides?.length ?? 0}`, axis: parts[0], at: parseNumber(parts[1], lineNo) });
      continue;
    }

    fail(lineNo, `unexpected line "${line}"`);
  }

  if (openLines.length > 0) fail(openLines.at(-1)!, 'unclosed block - missing "}"');
  fillInstances(doc, partLines);
  return doc;
}

/** Draws the copies of components, which the file only describes by their differences. */
function fillInstances(doc: DesignDoc, partLines: PartLines): void {
  const masters = mastersOf(doc);
  if (masters.size === 0) return;
  const done = new Set<DesignNode>();
  const fill = (node: DesignNode): void => {
    if (done.has(node)) return;
    done.add(node);
    const master = masters.get(node.instance ?? "");
    if (!master) {
      node.children.forEach(fill);
      return;
    }
    fill(master);
    if (node.children.length > 0) linkInstance(master, node);
    else {
      const { w, h } = node;
      rebuildInstance(master, node, new Map(), { w: master.w, h: master.h });
      const keys = new Map([...partKeys(master)].map(([key, part]) => [key, part.id]));
      const parts = new Map<string, DesignNode>([["", node]]);
      const visit = (nodes: DesignNode[]): void => {
        for (const child of nodes) {
          parts.set(child.part!, child);
          visit(child.children);
        }
      };
      visit(node.children);
      for (const { key, line, lineNo } of partLines.get(node) ?? []) {
        const target = parts.get(key === "" ? "" : (keys.get(key) ?? "?"));
        if (target) parseProperty(target, line, lineNo, partLines);
      }
      if (w !== master.w || h !== master.h) rebuildInstance(master, node, overridesOf(master, node), { w, h });
    }
  };
  doc.root.forEach(fill);
}
