// Writes a design as .slate text, always in the same way, so versions differ only in what was changed.

import { mastersOf } from "../components/instances.ts";
import { commentLines } from "./comment-block.ts";
import type { DesignDoc } from "../design/model.ts";
import { escapeQuoted, formatNumber, requirementLine, stableJson, storyLines } from "./text.ts";
import { walkNodes } from "../design/tree.ts";
import { serializeNode } from "./layer-writer.ts";

/** The pictures layers show, by name; the others are left out of the file. */
function usedImages(doc: DesignDoc): string[] {
  const images = doc.images ?? {};
  const used = new Set<string>();
  walkNodes(doc.root, (node) => {
    if (node.image !== undefined) used.add(node.image);
    for (const { type, default: preset } of node.properties ?? []) if (type === "image" && typeof preset === "string") used.add(preset);
    for (const value of Object.values(node.props ?? {})) if (typeof value === "string") used.add(value);
  });
  return Object.keys(images)
    .filter((name) => used.has(name))
    .sort()
    .map((name) => `image-data "${escapeQuoted(name)}" ${images[name]}`);
}

function formSections({ jsonforms }: DesignDoc): string[][] {
  const { dataSchema, module, messages } = jsonforms ?? {};
  return [
    dataSchema === undefined
      ? []
      : [
          "jf-data {",
          ...JSON.stringify(dataSchema, null, 2)
            .split("\n")
            .map((line) => `  ${line}`),
          "}",
        ],
    module ? [`jf-module ${JSON.stringify(module)}`] : [],
    messages && Object.keys(messages).length > 0 ? [`jf-messages ${stableJson(messages)}`] : [],
  ];
}

function translationSections({ i18n }: DesignDoc): string[][] {
  if (!i18n) return [];
  const languages = Object.entries(i18n.texts).sort(([a], [b]) => a.localeCompare(b));
  return [
    [`language ${i18n.language}`],
    ...languages.map(([language, texts]) => [
      `translations ${language} {`,
      ...Object.keys(texts)
        .sort()
        .map((key) => `  "${escapeQuoted(key)}" "${escapeQuoted(texts[key])}"`),
      "}",
    ]),
  ];
}

function layerLines(doc: DesignDoc): string[] {
  const masters = mastersOf(doc);
  const lines: string[] = [];
  for (const node of doc.root) serializeNode(node, 0, lines, masters);
  return lines;
}

/** Serializes a document deterministically, in sections with an empty line between them. */
export function serializeDesign(doc: DesignDoc): string {
  const sections = [
    [`name "${escapeQuoted(doc.name)}"`],
    (doc.uses ?? []).map((use) => `use "${escapeQuoted(use)}"`),
    Object.keys(doc.tokens)
      .sort()
      .map((name) => `token ${name} ${doc.tokens[name]}`),
    (doc.guides ?? []).map(({ axis, at }) => `guide ${axis} ${formatNumber(at)}`),
    ...formSections(doc),
    ...translationSections(doc),
    usedImages(doc),
    ...(doc.comments ?? []).map(commentLines),
    (doc.requirements ?? []).map(requirementLine),
    ...(doc.stories ?? []).map((story) => [`story "${escapeQuoted(story.name)}" {`, ...storyLines(story).map((line) => `  ${line}`), "}"]),
    layerLines(doc),
  ];
  const written = sections.filter((lines) => lines.length > 0).map((lines) => lines.join("\n"));
  return `${written.join("\n\n")}\n`;
}
