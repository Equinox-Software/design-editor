// Every text of the design with its key and its text in each language. The fields write into the design.

import type { Editor } from "../../core/editing/state.ts";
import { messagesIn, renameKey, setTranslation, sourceLanguage, targetLanguages, type TextRow, textRows } from "../../core/texts/translations.ts";
import { m } from "../../paraglide/messages.js";
import type { Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import { languageName } from "./language-names.ts";

export interface TableHooks {
  toast: Toast;
  jump: (nodeId: string) => void;
  /** A translation was written. */
  translated(): void;
  /** A key has another name, or keeps its old one. */
  renamed(): void;
}

export interface TextFilter {
  search: string;
  onlyMissing: boolean;
  limit: number;
}

type Texts = Map<string, ReturnType<typeof messagesIn>>;

const TABLE =
  "texts-table w-full border-collapse text-base [&_th]:py-1.5 [&_th]:px-2 [&_th]:border-b [&_th]:border-b-line-strong [&_th]:text-muted [&_th]:text-sm [&_th]:font-semibold [&_th]:text-left [&_td]:min-w-42.5 [&_td]:py-1 [&_td]:pr-2 [&_td]:pl-0 [&_td]:border-b [&_td]:border-b-base-300 [&_td]:align-top [&_input]:w-full [&_input]:py-1.5 [&_input]:px-2 [&_input]:border [&_input]:border-transparent [&_input]:rounded-lg [&_input]:bg-transparent [&_input]:text-base-content [&_input]:text-base [&_input]:leading-[1.4] [&_textarea]:w-full [&_textarea]:py-1.5 [&_textarea]:px-2 [&_textarea]:border [&_textarea]:border-transparent [&_textarea]:rounded-lg [&_textarea]:bg-transparent [&_textarea]:text-base-content [&_textarea]:text-base [&_textarea]:leading-[1.4] [&_textarea]:block [&_textarea]:field-sizing-content [&_textarea]:min-h-8 [&_textarea]:resize-y [&_textarea.missing]:border-warning/45 [&_textarea.missing]:bg-warning/7 [&_input]:hover:border-line-strong [&_input]:hover:bg-base-100 [&_input]:focus:border-line-strong [&_input]:focus:bg-base-100 [&_textarea]:hover:border-line-strong [&_textarea]:hover:bg-base-100 [&_textarea]:focus:border-line-strong [&_textarea]:focus:bg-base-100 [&_input]:focus-visible:border-primary [&_input]:focus-visible:outline-none [&_textarea]:focus-visible:border-primary [&_textarea]:focus-visible:outline-none [&_*]:placeholder:text-muted";

const isWanted = (row: TextRow, texts: Texts, { search, onlyMissing }: TextFilter): boolean => {
  const wanted = search.trim().toLowerCase();
  const translations = [...texts.values()].map((messages) => messages[row.key]);
  if (onlyMissing && translations.every((text) => text !== undefined)) return false;
  return !wanted || [row.key, row.source, row.screen, ...translations].some((text) => text?.toLowerCase().includes(wanted));
};

function nothingFound(hasTexts: boolean, { search, onlyMissing }: TextFilter): HTMLElement {
  if (!hasTexts) return emptyState("info", m.texts_none(), m.texts_none_text());
  return onlyMissing && !search.trim() ? emptyState("check", m.texts_all_translated()) : emptyState("search", m.texts_no_match());
}

function keyCell(editor: Editor, row: TextRow, { toast, renamed }: TableHooks): HTMLElement {
  const key = el("input");
  Object.assign(key, { value: row.key, spellcheck: false, readOnly: row.nodeIds.length === 0 });
  key.setAttribute("aria-label", m.texts_key_of({ text: row.source }));
  key.addEventListener("change", () => {
    let problem: string | null = null;
    editor.update((doc) => void (problem = renameKey(doc, row.key, key.value.trim())));
    if (problem) toast(problem, "warning");
    renamed();
  });
  const cell = el("td", "[&_input]:font-mono [&_input]:text-sm");
  cell.append(key);
  return cell;
}

function sourceCell({ source, screen, nodeIds }: TextRow, jump: (nodeId: string) => void): HTMLElement {
  const cell = el("td", "py-2.5! px-2! [&_small]:block [&_small]:text-muted [&_small]:text-xs");
  if (nodeIds.length > 0) {
    cell.append(
      button(
        "p-0 bg-transparent text-base-content text-base text-left whitespace-pre-line hover:text-primary hover:underline",
        source,
        () => jump(nodeIds[0]),
        m.texts_show_on({ screen }),
      ),
    );
  } else cell.textContent = source;
  cell.append(el("small", "", nodeIds.length > 1 ? `${screen} · ${m.count_layers({ count: nodeIds.length })}` : screen));
  return cell;
}

function translationCell(editor: Editor, { key }: TextRow, language: string, value: string, translated: () => void): HTMLElement {
  const field = el("textarea", value ? "" : "missing");
  Object.assign(field, { rows: 1, value, placeholder: m.texts_not_translated(), lang: language.replace("_", "-") });
  field.setAttribute("aria-label", m.texts_key_in({ key, language: languageName(language) }));
  field.addEventListener("change", () => {
    editor.update((doc) => setTranslation(doc, key, language, field.value.trim()));
    field.classList.toggle("missing", !field.value.trim());
    translated();
  });
  const cell = el("td");
  cell.append(field);
  return cell;
}

function headRow(languages: string[]): HTMLElement {
  const row = el("tr");
  row.append(...[m.texts_key(), ...languages.map(languageName)].map((title) => Object.assign(el("th", "", title), { scope: "col" })));
  const head = el("thead");
  head.append(row);
  return head;
}

/** The table, and a button when there are more texts; or why there are none. */
export function textsTable(editor: Editor, filter: TextFilter, hooks: TableHooks, moreButton: (hidden: number) => HTMLElement): HTMLElement[] {
  const rows = textRows(editor.doc);
  const targets = targetLanguages(editor.doc);
  const texts: Texts = new Map(targets.map((language) => [language, messagesIn(editor.doc, language, rows)]));
  const found = rows.filter((row) => isWanted(row, texts, filter));
  if (found.length === 0) return [nothingFound(rows.length > 0, filter)];

  const body = el("tbody");
  for (const row of found.slice(0, filter.limit)) {
    const line = el("tr");
    line.append(
      keyCell(editor, row, hooks),
      sourceCell(row, hooks.jump),
      ...targets.map((language) => translationCell(editor, row, language, texts.get(language)![row.key] ?? "", hooks.translated)),
    );
    body.append(line);
  }
  const table = el("table", TABLE);
  table.append(headRow([sourceLanguage(editor.doc), ...targets]), body);
  return [table, ...(found.length > filter.limit ? [moreButton(found.length - filter.limit)] : [])];
}
