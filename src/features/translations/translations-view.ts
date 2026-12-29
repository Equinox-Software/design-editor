// The Translations view: every text of the design with its key and its text in
// each language, and the message files of the app, read and written.

import { errorMessage } from "../../shared/text.ts";
import { button, el } from "../../ui/dom.ts";
import { emptyState } from "../../ui/empty.ts";
import type { Toast } from "../../ui/alert.ts";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { LANGUAGE, messagesLanguage, parseMessagesJson, parseProperties } from "../../core/i18n.ts";
import { downloadFile } from "../../platform/rasterize.ts";
import type { Editor } from "../../core/state.ts";
import {
  addLanguage,
  defaultFileLanguage,
  languageName,
  messageFiles,
  messagesIn,
  missingTexts,
  readLanguage,
  removeLanguage,
  renameKey,
  setSourceLanguage,
  setTranslation,
  sourceLanguage,
  takeMessages,
  targetLanguages,
  textRows,
  type MessageFormat,
  type TextRow,
} from "../../core/translations.ts";
import { zipFiles } from "../../exchange/zip.ts";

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
const PACKAGE_KEY = "slate.java-package";
const FORMATS: ReadonlyArray<{ id: MessageFormat; label: string; files: string }> = [
  { id: "react", label: "React", files: "messages.json, and messages_de.json for German" },
  { id: "tabris", label: "Tabris", files: "messages.properties, messages_en.properties for English, and Messages.java" },
];

export function createTranslationsView(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: TranslationsHooks): TranslationsView {
  let search = "";
  let onlyMissing = false;
  let limit = PAGE;
  let shown = "";
  const fallbacks: Partial<Record<MessageFormat, string>> = {};
  const languagesBox = el("div", "texts-languages");
  const tableBox = el("div", "texts-table-wrap");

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
    const written = el("label", "texts-source");
    written.append(
      "The design is written in",
      languageSelect(
        "Language of the design",
        [...new Set([...SUGGESTED, source])].sort((a, b) => languageName(a).localeCompare(languageName(b))),
        source,
        (language) => editor.update((doc) => setSourceLanguage(doc, language)),
      ),
    );
    const chips = targets.map((language) => {
      const done = rows.length - missingTexts(editor.doc, language, rows).length;
      const chip = el("div", `texts-language${done === rows.length ? " done" : ""}`);
      const name = languageName(language);
      const bar = el("progress");
      Object.assign(bar, { max: Math.max(1, rows.length), value: done });
      bar.setAttribute("aria-label", `${name}: ${done} of ${rows.length} translated`);
      const play = button("btn btn-link btn-xs", "", () => hooks.preview(language));
      showGlyph(play, "play", `Preview in ${name}`);
      const remove = button("btn btn-link btn-xs", "", () => {
        editor.update((doc) => removeLanguage(doc, language));
        hooks.toast(`Removed ${name}. Undo brings it back`);
      });
      showGlyph(remove, "trash", `Remove ${name}`);
      chip.append(el("strong", "", name), el("span", "texts-count", `${done} / ${rows.length}`), bar, play, remove);
      return chip;
    });
    const form = el("form", "add-form");
    const input = el("input", "input input-sm");
    Object.assign(input, { type: "text", placeholder: "Language, e.g. de", autocomplete: "off", spellcheck: false });
    input.setAttribute("aria-label", "Language to add");
    input.setAttribute("list", "texts-known-languages");
    const known = el("datalist");
    known.id = "texts-known-languages";
    known.append(
      ...SUGGESTED.filter((language) => language !== source && !targets.includes(language)).map((language) => new Option(languageName(language), language)),
    );
    const add = el("button", "btn btn-outline btn-sm");
    showGlyph(add, "plus", "Add language");
    add.type = "submit";
    input.addEventListener("input", () => input.setCustomValidity(""));
    form.append(input, known, add);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const typed = input.value.trim().toLowerCase();
      const language = SUGGESTED.find((entry) => languageName(entry).toLowerCase() === typed) ?? readLanguage(typed);
      const problem = !language
        ? "Use a code such as de or de_AT"
        : language === source
          ? "The design is written in this language"
          : targets.includes(language)
            ? "This language is already here"
            : "";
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
    summary.textContent = `${rows.length} ${rows.length === 1 ? "text" : "texts"}${targets.length > 0 ? ` · ${open === 0 ? "all translated" : `${open} missing`}` : ""}`;
    renderLanguages(rows);
  };

  const cell = (row: TextRow, language: string, value: string): HTMLElement => {
    const field = el("textarea", value ? "" : "missing");
    field.rows = 1;
    field.value = value;
    field.placeholder = "Not translated";
    field.lang = language.replace("_", "-");
    field.setAttribute("aria-label", `${row.key} in ${languageName(language)}`);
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
          ? emptyState("info", "No texts yet", "Every text layer of the design shows up here.")
          : onlyMissing && !wanted
            ? emptyState("check", "Everything is translated")
            : emptyState("search", "No text fits the filter"),
      );
      return;
    }
    const table = el("table", "texts-table");
    const head = el("tr");
    head.append(...["Key", languageName(source), ...targets.map(languageName)].map((title) => Object.assign(el("th", "", title), { scope: "col" })));
    const body = el("tbody");
    for (const row of found.slice(0, limit)) {
      const line = el("tr");
      const name = el("td", "texts-key");
      const key = el("input");
      Object.assign(key, { value: row.key, spellcheck: false, readOnly: row.nodeIds.length === 0 });
      key.setAttribute("aria-label", `Key of “${row.source}”`);
      key.addEventListener("change", () => {
        let problem: string | null = null;
        editor.update((doc) => void (problem = renameKey(doc, row.key, key.value.trim())));
        if (problem) hooks.toast(problem, "warning");
        shown = "";
        render();
      });
      name.append(key);
      const text = el("td", "texts-original");
      if (row.nodeIds.length > 0) {
        const jump = button("texts-jump", row.source, () => hooks.jump(row.nodeIds[0]));
        jump.title = `Show on ${row.screen}`;
        text.append(jump);
      } else text.textContent = row.source;
      text.append(el("small", "", `${row.screen}${row.nodeIds.length > 1 ? ` · ${row.nodeIds.length} layers` : ""}`));
      line.append(name, text, ...targets.map((language) => cell(row, language, texts.get(language)![row.key] ?? "")));
      body.append(line);
    }
    const top = el("thead");
    top.append(head);
    table.append(top, body);
    tableBox.replaceChildren(table);
    if (found.length > limit) {
      tableBox.append(
        button("btn btn-outline btn-sm", `Show ${Math.min(PAGE, found.length - limit)} more`, () => {
          limit += PAGE;
          renderTable();
        }),
      );
    }
  };

  const tools = (): HTMLElement => {
    const bar = el("div", "texts-tools");
    const filter = el("input", "input input-sm");
    Object.assign(filter, { type: "search", placeholder: "Filter texts and keys", value: search });
    filter.setAttribute("aria-label", "Filter texts and keys");
    filter.addEventListener("input", () => {
      search = filter.value;
      limit = PAGE;
      renderTable();
    });
    bar.append(filter);
    if (targetLanguages(editor.doc).length > 0) {
      const only = el("label", "texts-only");
      const box = el("input", "toggle toggle-sm");
      Object.assign(box, { type: "checkbox", checked: onlyMissing });
      box.setAttribute("role", "switch");
      box.addEventListener("change", () => {
        onlyMissing = box.checked;
        renderTable();
      });
      only.append(box, "Only what is missing");
      bar.append(only);
    }
    return bar;
  };

  const exportFiles = (format: MessageFormat, fallback: string, javaPackage: string): void => {
    const files = messageFiles(editor.doc, format, { fallback, javaPackage });
    const name = `${(editor.doc.name || "design").replace(/[^\w.-]+/g, "-")}-${format}-messages.zip`;
    downloadFile(name, new Blob([zipFiles(files)], { type: "application/zip" }));
    hooks.toast(`Exported ${files.map((file) => file.name).join(", ")}`, "success");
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
        taken.push(`${languageName(language)}: ${used} ${used === 1 ? "text" : "texts"}${matched > 0 ? `, ${matched} now with the key of the app` : ""}`);
      }
    });
    hooks.toast(taken.join(" · "), "success");
  };

  const filesCard = (): HTMLElement => {
    const card = el("section", "texts-files");
    card.append(el("h2", "", "Message files"));
    const known = [sourceLanguage(editor.doc), ...targetLanguages(editor.doc)];
    const fallbackOf = (format: MessageFormat): string => {
      const chosen = fallbacks[format];
      return chosen && known.includes(chosen) ? chosen : defaultFileLanguage(editor.doc, format);
    };
    for (const { id, label, files } of FORMATS) {
      const row = el("div", "settings-row");
      const text = el("span", "settings-label", label);
      text.append(el("small", "", files));
      const controls = el("span", "texts-file-controls");
      const usual = el("label", "", "Without a language in the name");
      usual.append(
        languageSelect(`Language of the ${label} file without a language in its name`, known, fallbackOf(id), (language) => (fallbacks[id] = language)),
      );
      controls.append(usual);
      const javaPackage = el("input", "input input-sm");
      if (id === "tabris") {
        Object.assign(javaPackage, { value: safeLocalStorage()?.getItem(PACKAGE_KEY) ?? "", placeholder: "app.language", spellcheck: false });
        javaPackage.setAttribute("aria-label", "Java package of Messages.java");
        javaPackage.title = "Java package of Messages.java and the bundles";
        javaPackage.pattern = "[a-z_][\\w]*(\\.[a-z_][\\w]*)*";
        javaPackage.addEventListener("change", () => safeLocalStorage()?.setItem(PACKAGE_KEY, javaPackage.value.trim()));
        controls.append(javaPackage);
      }
      controls.append(
        glyphButton("btn btn-outline btn-sm", "download", "Download", `Download the ${label} files`, () => {
          if (javaPackage.reportValidity()) exportFiles(id, fallbackOf(id), javaPackage.value.trim());
        }),
      );
      row.append(text, controls);
      card.append(row);
    }
    const row = el("div", "settings-row");
    const text = el("span", "settings-label", "Files of the app");
    text.append(el("small", "", "Takes over translations, and the keys the app already has for the texts of the design."));
    const picker = el("input", "hidden");
    Object.assign(picker, { type: "file", multiple: true, accept: ".json,.properties" });
    picker.setAttribute("aria-label", "Message files to import");
    picker.addEventListener("change", () => {
      const files = [...(picker.files ?? [])];
      picker.value = "";
      if (files.length > 0) importFiles(files, fallbackOf).catch((cause: unknown) => hooks.toast(`Could not read the files: ${errorMessage(cause)}`, "error"));
    });
    row.append(
      text,
      picker,
      glyphButton("btn btn-outline btn-sm", "upload", "Import files…", "Import files…", () => picker.click()),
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
