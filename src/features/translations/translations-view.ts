// The Translations view: the languages of the design, all of its texts and the message files of the app.

import type { Editor } from "../../core/editing/state.ts";
import { missingTexts, targetLanguages, textRows } from "../../core/texts/translations.ts";
import { m } from "../../paraglide/messages.js";
import { button, el } from "../../ui/dom.ts";
import { languageParts, type LanguagesHooks } from "./languages-bar.ts";
import { createMessageFilesCard } from "./message-files-card.ts";
import { type TextFilter, textsTable } from "./texts-table.ts";

export interface TranslationsView {
  render(): void;
}

interface TranslationsHooks extends LanguagesHooks {
  jump: (nodeId: string) => void;
}

const PAGE = 200;
const TOOLS = "flex flex-wrap items-center gap-3.5 text-base";

/** Whether somebody writes in a field of the container. */
function isTypingIn(container: HTMLElement): boolean {
  const active = document.activeElement;
  if (!container.contains(active)) return false;
  return active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && active.type !== "checkbox");
}

export function createTranslationsView(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: TranslationsHooks): TranslationsView {
  const filter: TextFilter = { search: "", onlyMissing: false, limit: PAGE };
  let shown = "";
  const languages = el("div", "texts-languages flex flex-wrap items-center gap-2.5 text-base");
  const table = el("div", "overflow-x-auto");
  const files = createMessageFilesCard(editor, hooks.toast);

  const renderLanguages = (): void => {
    const rows = textRows(editor.doc);
    const missing = targetLanguages(editor.doc).reduce((count, language) => count + missingTexts(editor.doc, language, rows).length, 0);
    summary.textContent = missing > 0 ? m.texts_missing({ count: missing }) : "";
    languages.replaceChildren(...languageParts(editor, rows, hooks));
  };

  const tableHooks = {
    ...hooks,
    translated: renderLanguages,
    renamed: () => {
      shown = "";
      render();
    },
  };
  const moreButton = (hidden: number): HTMLElement =>
    button("btn btn-outline btn-sm", m.show_more({ count: Math.min(PAGE, hidden) }), () => {
      filter.limit += PAGE;
      renderTable();
    });
  const renderTable = (): void => table.replaceChildren(...textsTable(editor, filter, tableHooks, moreButton));

  const searchField = (): HTMLElement => {
    const field = el("input", "input input-sm flex-[1_1_220px] max-w-90");
    Object.assign(field, { type: "search", placeholder: m.texts_filter(), value: filter.search });
    field.setAttribute("aria-label", m.texts_filter());
    field.addEventListener("input", () => {
      Object.assign(filter, { search: field.value, limit: PAGE });
      renderTable();
    });
    return field;
  };

  const missingSwitch = (): HTMLElement => {
    const box = el("input", "toggle toggle-sm");
    Object.assign(box, { type: "checkbox", checked: filter.onlyMissing });
    box.setAttribute("role", "switch");
    box.addEventListener("change", () => {
      filter.onlyMissing = box.checked;
      renderTable();
    });
    const label = el("label", "flex items-center gap-2");
    label.append(box, m.texts_only_missing());
    return label;
  };

  const render = (): void => {
    const revision = String(editor.docRevision);
    if (shown === revision || (shown !== "" && isTypingIn(container) && document.activeElement!.closest(".texts-table"))) return;
    shown = revision;
    renderLanguages();
    renderTable();
    const tools = el("div", TOOLS);
    tools.append(searchField(), ...(targetLanguages(editor.doc).length > 0 ? [missingSwitch()] : []));
    container.replaceChildren(languages, tools, table, files.draw());
  };
  return { render };
}
