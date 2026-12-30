// The Translations view: every text of the design with its key and its text in
// each language, and the message files of the app, read and written.

import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import { errorMessage } from "../../shared/text.ts";
import { SETTINGS_LABEL, SETTINGS_ROW } from "../../ui/classes.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import type { Toast } from "../../ui/alert.ts";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { LANGUAGE, messagesLanguage, parseMessagesJson, parseProperties } from "../../core/format/i18n.ts";
import { downloadFile } from "../../platform/rasterize.ts";
import type { Editor } from "../../core/editing/state.ts";
import {
  addLanguage,
  languageName as languageNameIn,
  messagesIn,
  missingTexts,
  readLanguage,
  removeLanguage,
  renameKey,
  setSourceLanguage,
  setTranslation,
  sourceLanguage,
  targetLanguages,
  textRows,
  type TextRow,
} from "../../core/texts/translations.ts";
import { zipFiles } from "../../exchange/documents/zip.ts";
import { defaultFileLanguage, messageFiles, takeMessages, type MessageFormat } from "../../core/texts/message-files.ts";

export interface TranslationsView {
  render(): void;
}

interface TranslationsHooks {
  toast: Toast;
  jump: (nodeId: string) => void;
  /** Shows the design in a language. */
  preview: (language: string) => void;
}

const SUGGESTED = ["cs", "da", "de", "en", "es", "fr", "hu", "it", "nl", "pl", "pt", "sk", "sl", "sv"];
const PAGE = 200;
const languageName = (language: string): string => languageNameIn(language, getLocale());
const PACKAGE_KEY = "slate.java-package";
const FORMATS: ReadonlyArray<{ id: MessageFormat; label: string; files: string }> = [
  { id: "react", label: "React", files: m.texts_files_react() },
  { id: "tabris", label: "Tabris", files: m.texts_files_tabris() },
];

export function createTranslationsView(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: TranslationsHooks): TranslationsView {
  let search = "";
  let onlyMissing = false;
  let limit = PAGE;
  let shown = "";
  const fallbacks: Partial<Record<MessageFormat, string>> = {};
  const languagesBox = el("div", "texts-languages flex flex-wrap items-center gap-2.5 text-base");
  const tableBox = el("div", "overflow-x-auto");

  const languageSelect = (label: string, languages: string[], value: string, change: (language: string) => void): HTMLSelectElement => {
    const select = el("select", "select select-sm");
    select.setAttribute("aria-label", label);
    select.append(...languages.map((language) => new Option(languageName(language), language, false, language === value)));
    select.addEventListener("change", () => change(select.value));
    return select;
  };

  const renderLanguages = (rows: TextRow[]): void => {
    const source = sourceLanguage(editor.doc);
    const targets = targetLanguages(editor.doc);
    const written = el("label", "flex items-center gap-2");
    written.append(
      m.texts_written_in(),
      languageSelect(
        m.texts_design_language(),
        [...new Set([...SUGGESTED, source])].sort((a, b) => languageName(a).localeCompare(languageName(b))),
        source,
        (language) => editor.update((doc) => setSourceLanguage(doc, language)),
      ),
    );
    const chips = targets.map((language) => {
      const done = rows.length - missingTexts(editor.doc, language, rows).length;
      const chip = el(
        "div",
        `flex items-center gap-2 py-1 pr-1.5 pl-2.75 border border-base-300 rounded-lg bg-base-200 [&_strong]:font-semibold [&_progress]:appearance-none [&_progress]:w-16 [&_progress]:h-1.25 [&_progress]:border-0 [&_progress]:rounded-sm [&_progress]:overflow-hidden [&_progress]:bg-base-content/14 [&_progress::-webkit-progress-bar]:bg-transparent [&_progress::-webkit-progress-value]:bg-warning [&_progress::-moz-progress-bar]:bg-warning [&.done]:[&_progress::-webkit-progress-value]:bg-success [&.done]:[&_progress::-moz-progress-bar]:bg-success${done === rows.length ? " done" : ""}`,
      );
      const name = languageName(language);
      const bar = el("progress");
      Object.assign(bar, { max: Math.max(1, rows.length), value: done });
      bar.setAttribute("aria-label", m.texts_progress({ language: name, done, total: rows.length }));
      const play = button("btn btn-link btn-xs", "", () => hooks.preview(language));
      showGlyph(play, "play", m.texts_preview_in({ language: name }));
      const remove = button("btn btn-link btn-xs", "", () => {
        editor.update((doc) => removeLanguage(doc, language));
        hooks.toast(m.texts_removed({ language: name }));
      });
      showGlyph(remove, "trash", m.texts_remove({ language: name }));
      chip.append(el("strong", "", name), el("span", "text-muted text-sm tabular-nums", `${done} / ${rows.length}`), bar, play, remove);
      return chip;
    });
    const form = el("form", "flex items-center gap-1.5 [.texts-languages_&]:m-0");
    const input = el("input", "input input-sm");
    Object.assign(input, { type: "text", placeholder: m.texts_language_example(), autocomplete: "off", spellcheck: false });
    input.setAttribute("aria-label", m.texts_language_to_add());
    input.setAttribute("list", "texts-known-languages");
    const known = el("datalist");
    known.id = "texts-known-languages";
    known.append(
      ...SUGGESTED.filter((language) => language !== source && !targets.includes(language)).map((language) => new Option(languageName(language), language)),
    );
    const add = el("button", "btn btn-outline btn-sm");
    showGlyph(add, "plus", m.texts_add_language());
    add.type = "submit";
    input.addEventListener("input", () => input.setCustomValidity(""));
    form.append(input, known, add);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const typed = input.value.trim().toLowerCase();
      const language = SUGGESTED.find((entry) => languageName(entry).toLowerCase() === typed) ?? readLanguage(typed);
      const problem = !language ? m.texts_code_wrong() : language === source ? m.texts_code_source() : targets.includes(language) ? m.texts_code_known() : "";
      if (problem || !language) {
        input.setCustomValidity(problem);
        input.reportValidity();
        return;
      }
      editor.update((doc) => addLanguage(doc, language));
    });
    languagesBox.replaceChildren(written, ...chips, form);
  };

  const sync = (rows = textRows(editor.doc)): void => {
    const targets = targetLanguages(editor.doc);
    const open = targets.reduce((count, language) => count + missingTexts(editor.doc, language, rows).length, 0);
    summary.textContent = open > 0 ? m.texts_missing({ count: open }) : "";
    renderLanguages(rows);
  };

  const cell = (row: TextRow, language: string, value: string): HTMLElement => {
    const field = el("textarea", value ? "" : "missing");
    field.rows = 1;
    field.value = value;
    field.placeholder = m.texts_not_translated();
    field.lang = language.replace("_", "-");
    field.setAttribute("aria-label", m.texts_key_in({ key: row.key, language: languageName(language) }));
    field.addEventListener("change", () => {
      editor.update((doc) => setTranslation(doc, row.key, language, field.value.trim()));
      field.classList.toggle("missing", !field.value.trim());
      sync();
    });
    const box = el("td");
    box.append(field);
    return box;
  };

  const renderTable = (): void => {
    const rows = textRows(editor.doc);
    const source = sourceLanguage(editor.doc);
    const targets = targetLanguages(editor.doc);
    const texts = new Map(targets.map((language) => [language, messagesIn(editor.doc, language, rows)]));
    const wanted = search.trim().toLowerCase();
    const found = rows.filter((row) => {
      const translations = targets.map((language) => texts.get(language)![row.key]);
      if (onlyMissing && translations.every((text) => text !== undefined)) return false;
      return !wanted || [row.key, row.source, row.screen, ...translations].some((text) => text?.toLowerCase().includes(wanted));
    });
    if (found.length === 0) {
      tableBox.replaceChildren(
        rows.length === 0
          ? emptyState("info", m.texts_none(), m.texts_none_text())
          : onlyMissing && !wanted
            ? emptyState("check", m.texts_all_translated())
            : emptyState("search", m.texts_no_match()),
      );
      return;
    }
    const table = el(
      "table",
      "texts-table w-full border-collapse text-base [&_th]:py-1.5 [&_th]:px-2 [&_th]:border-b [&_th]:border-b-line-strong [&_th]:text-muted [&_th]:text-sm [&_th]:font-semibold [&_th]:text-left [&_td]:min-w-42.5 [&_td]:py-1 [&_td]:pr-2 [&_td]:pl-0 [&_td]:border-b [&_td]:border-b-base-300 [&_td]:align-top [&_input]:w-full [&_input]:py-1.5 [&_input]:px-2 [&_input]:border [&_input]:border-transparent [&_input]:rounded-lg [&_input]:bg-transparent [&_input]:text-base-content [&_input]:text-base [&_input]:leading-[1.4] [&_textarea]:w-full [&_textarea]:py-1.5 [&_textarea]:px-2 [&_textarea]:border [&_textarea]:border-transparent [&_textarea]:rounded-lg [&_textarea]:bg-transparent [&_textarea]:text-base-content [&_textarea]:text-base [&_textarea]:leading-[1.4] [&_textarea]:block [&_textarea]:field-sizing-content [&_textarea]:min-h-8 [&_textarea]:resize-y [&_textarea.missing]:border-warning/45 [&_textarea.missing]:bg-warning/7 [&_input]:hover:border-line-strong [&_input]:hover:bg-base-100 [&_input]:focus:border-line-strong [&_input]:focus:bg-base-100 [&_textarea]:hover:border-line-strong [&_textarea]:hover:bg-base-100 [&_textarea]:focus:border-line-strong [&_textarea]:focus:bg-base-100 [&_input]:focus-visible:border-primary [&_input]:focus-visible:outline-none [&_textarea]:focus-visible:border-primary [&_textarea]:focus-visible:outline-none [&_*]:placeholder:text-muted",
    );
    const head = el("tr");
    head.append(...[m.texts_key(), languageName(source), ...targets.map(languageName)].map((title) => Object.assign(el("th", "", title), { scope: "col" })));
    const body = el("tbody");
    for (const row of found.slice(0, limit)) {
      const line = el("tr");
      const name = el("td", "[&_input]:font-mono [&_input]:text-sm");
      const key = el("input");
      Object.assign(key, { value: row.key, spellcheck: false, readOnly: row.nodeIds.length === 0 });
      key.setAttribute("aria-label", m.texts_key_of({ text: row.source }));
      key.addEventListener("change", () => {
        let problem: string | null = null;
        editor.update((doc) => void (problem = renameKey(doc, row.key, key.value.trim())));
        if (problem) hooks.toast(problem, "warning");
        shown = "";
        render();
      });
      name.append(key);
      const text = el("td", "py-2.5! px-2! [&_small]:block [&_small]:text-muted [&_small]:text-xs");
      if (row.nodeIds.length > 0) {
        const jump = button("p-0 bg-transparent text-base-content text-base text-left whitespace-pre-line hover:text-primary hover:underline", row.source, () =>
          hooks.jump(row.nodeIds[0]),
        );
        jump.title = m.texts_show_on({ screen: row.screen });
        text.append(jump);
      } else text.textContent = row.source;
      text.append(el("small", "", `${row.screen}${row.nodeIds.length > 1 ? ` · ${m.count_layers({ count: row.nodeIds.length })}` : ""}`));
      line.append(name, text, ...targets.map((language) => cell(row, language, texts.get(language)![row.key] ?? "")));
      body.append(line);
    }
    const top = el("thead");
    top.append(head);
    table.append(top, body);
    tableBox.replaceChildren(table);
    if (found.length > limit) {
      tableBox.append(
        button("btn btn-outline btn-sm", m.show_more({ count: Math.min(PAGE, found.length - limit) }), () => {
          limit += PAGE;
          renderTable();
        }),
      );
    }
  };

  const tools = (): HTMLElement => {
    const bar = el("div", "flex flex-wrap items-center gap-3.5 text-base [&_input[type=search]]:flex-[1_1_220px] [&_input[type=search]]:max-w-90");
    const filter = el("input", "input input-sm");
    Object.assign(filter, { type: "search", placeholder: m.texts_filter(), value: search });
    filter.setAttribute("aria-label", m.texts_filter());
    filter.addEventListener("input", () => {
      search = filter.value;
      limit = PAGE;
      renderTable();
    });
    bar.append(filter);
    if (targetLanguages(editor.doc).length > 0) {
      const only = el("label", "flex items-center gap-2");
      const box = el("input", "toggle toggle-sm");
      Object.assign(box, { type: "checkbox", checked: onlyMissing });
      box.setAttribute("role", "switch");
      box.addEventListener("change", () => {
        onlyMissing = box.checked;
        renderTable();
      });
      only.append(box, m.texts_only_missing());
      bar.append(only);
    }
    return bar;
  };

  const exportFiles = (format: MessageFormat, fallback: string, javaPackage: string): void => {
    const files = messageFiles(editor.doc, format, { fallback, javaPackage });
    const name = `${(editor.doc.name || "design").replace(/[^\w.-]+/g, "-")}-${format}-messages.zip`;
    downloadFile(name, new Blob([zipFiles(files)], { type: "application/zip" }));
    hooks.toast(m.texts_exported({ files: files.map((file) => file.name).join(", ") }), "success");
  };

  const importFiles = async (files: File[], fallback: (format: MessageFormat) => string): Promise<void> => {
    const source = sourceLanguage(editor.doc);
    const read = await Promise.all(
      files.map(async (file) => {
        const format: MessageFormat = /\.json$/i.test(file.name) ? "react" : "tabris";
        const suffix = /_([a-z]{2}(?:_[A-Z]{2})?)\.\w+$/.exec(file.name)?.[1];
        const language = suffix && LANGUAGE.test(suffix) ? suffix : (messagesLanguage(file.name) ?? fallback(format));
        const text = await file.text();
        return { format, language, messages: format === "react" ? parseMessagesJson(text) : parseProperties(text) };
      }),
    );
    // The file in the language of the design tells which key the app has for a text.
    read.sort((a, b) => Number(b.language === source) - Number(a.language === source));
    const taken: string[] = [];
    editor.update((doc) => {
      for (const { format, language, messages } of read) {
        const { used, matched } = takeMessages(doc, format, language, messages);
        const parts = [
          m.texts_imported({ language: languageName(language), count: used }),
          ...(matched > 0 ? [m.texts_imported_keys({ count: matched })] : []),
        ];
        taken.push(parts.join(", "));
      }
    });
    hooks.toast(taken.join(" · "), "success");
  };

  const filesCard = (): HTMLElement => {
    const card = el(
      "section",
      "pt-3 pb-1.5 px-4 border border-base-300 rounded-xl bg-base-200 [&_h2]:mt-0 [&_h2]:mb-1 [&_h2]:mx-0 [&_h2]:text-base [&_h2]:font-[650]",
    );
    card.append(el("h2", "", m.texts_files()));
    const known = [sourceLanguage(editor.doc), ...targetLanguages(editor.doc)];
    const fallbackOf = (format: MessageFormat): string => {
      const chosen = fallbacks[format];
      return chosen && known.includes(chosen) ? chosen : defaultFileLanguage(editor.doc, format);
    };
    for (const { id, label, files } of FORMATS) {
      const row = el("div", SETTINGS_ROW);
      const text = el("span", SETTINGS_LABEL, label);
      text.append(el("small", "", files));
      const controls = el(
        "span",
        "flex flex-wrap justify-end items-center gap-2 [&_label]:flex [&_label]:items-center [&_label]:gap-1.5 [&_label]:text-muted [&_label]:text-sm",
      );
      const usual = el("label", "", m.texts_unnamed());
      usual.append(languageSelect(m.texts_unnamed_of({ format: label }), known, fallbackOf(id), (language) => (fallbacks[id] = language)));
      controls.append(usual);
      const javaPackage = el("input", "input input-sm");
      if (id === "tabris") {
        Object.assign(javaPackage, { value: safeLocalStorage()?.getItem(PACKAGE_KEY) ?? "", placeholder: "app.language", spellcheck: false });
        javaPackage.setAttribute("aria-label", m.texts_java_package());
        javaPackage.title = m.texts_java_package_title();
        javaPackage.pattern = "[a-z_][\\w]*(\\.[a-z_][\\w]*)*";
        javaPackage.addEventListener("change", () => safeLocalStorage()?.setItem(PACKAGE_KEY, javaPackage.value.trim()));
        controls.append(javaPackage);
      }
      controls.append(
        glyphButton("btn btn-outline btn-sm", "download", m.texts_download(), m.texts_download_of({ format: label }), () => {
          if (javaPackage.reportValidity()) exportFiles(id, fallbackOf(id), javaPackage.value.trim());
        }),
      );
      row.append(text, controls);
      card.append(row);
    }
    const row = el("div", SETTINGS_ROW);
    const text = el("span", SETTINGS_LABEL, m.texts_app_files());
    text.append(el("small", "", m.texts_app_files_hint()));
    const picker = el("input", "hidden");
    Object.assign(picker, { type: "file", multiple: true, accept: ".json,.properties" });
    picker.setAttribute("aria-label", m.texts_import_label());
    picker.addEventListener("change", () => {
      const files = [...(picker.files ?? [])];
      picker.value = "";
      if (files.length > 0)
        importFiles(files, fallbackOf).catch((cause: unknown) => hooks.toast(m.texts_import_failed({ error: errorMessage(cause) }), "error"));
    });
    row.append(
      text,
      picker,
      glyphButton("btn btn-outline btn-sm", "upload", m.texts_import(), m.texts_import(), () => picker.click()),
    );
    card.append(row);
    return card;
  };

  const render = (): void => {
    const active = document.activeElement;
    const isTyping =
      container.contains(active) && (active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && active.type !== "checkbox"));
    if (shown === String(editor.docRevision) || (isTyping && shown !== "" && active.closest(".texts-table"))) return;
    shown = String(editor.docRevision);
    sync();
    container.replaceChildren(languagesBox, tools(), tableBox, filesCard());
    renderTable();
  };
  return { render };
}
