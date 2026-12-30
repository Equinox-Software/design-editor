// Texts without a translation, and translations that are too long for their layer.

import type { DesignNode } from "../design/model.ts";
import { type CountLines, DEFAULT_LINE_HEIGHT } from "../design/text-metrics.ts";
import { findNode } from "../design/tree.ts";
import { languageName, messagesIn, missingTexts, targetLanguages, type TextRow, textRows } from "../texts/translations.ts";
import { addFinding, type CheckRun, textFits } from "./check-run.ts";

/** Translations are measured with `lines` itself, since the run remembers the lines of the texts in the design. */
export function checkTranslations(run: CheckRun, lines: CountLines): void {
  const languages = targetLanguages(run.doc);
  if (languages.length === 0) return;
  const rows = textRows(run.doc);
  for (const language of languages) {
    checkMissing(run, language, rows);
    const messages = messagesIn(run.doc, language, rows);
    for (const row of rows) if (messages[row.key]) checkLength(run, lines, language, row, messages[row.key]);
  }
}

function checkMissing(run: CheckRun, language: string, rows: TextRow[]): void {
  const missing = missingTexts(run.doc, language, rows);
  if (missing.length === 0) return;
  const [{ source, nodeIds }] = missing;
  const count = `${missing.length} ${missing.length === 1 ? "text has" : "texts have"}`;
  addFinding(run, "Translations", "warning", `${count} no ${languageName(language)} translation, such as "${source}"`, nodeIds[0]);
}

function checkLength(run: CheckRun, lines: CountLines, language: string, row: TextRow, text: string): void {
  for (const id of row.nodeIds) {
    const node = findNode(run.doc.root, id);
    if (!node?.visible || !textFits(node, run.countLines)) continue;
    const translated: DesignNode = { ...node, text, runs: undefined };
    if (textFits(translated, lines)) continue;
    const height = Math.ceil(lines(translated, node.w) * node.fontSize * (node.lineHeight ?? DEFAULT_LINE_HEIGHT));
    addFinding(run, "Translations", "warning", `${row.screen}: "${node.name}" does not fit its box in ${languageName(language)}: "${text}"`, id, {
      rule: "text-cut-translated",
      layer: node.name,
      screen: row.screen,
      fix: { kind: "fit-height", label: `Fit the box height to ${height}px`, height },
    });
  }
}
