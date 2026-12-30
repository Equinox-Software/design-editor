// The message files of the app: downloading them for a framework, and reading them into the design.

import type { Editor } from "../../core/editing/state.ts";
import { LANGUAGE, messagesLanguage, parseMessagesJson, parseProperties } from "../../core/format/i18n.ts";
import { defaultFileLanguage, messageFiles, type MessageFormat, takeMessages } from "../../core/texts/message-files.ts";
import { sourceLanguage, targetLanguages } from "../../core/texts/translations.ts";
import { zipFiles } from "../../exchange/documents/zip.ts";
import { m } from "../../paraglide/messages.js";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { downloadFile } from "../../platform/rasterize.ts";
import { errorMessage } from "../../shared/text.ts";
import type { Toast } from "../../ui/alert.ts";
import { SETTINGS_LABEL, SETTINGS_ROW } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { languageName, languageSelect } from "./language-names.ts";

const PACKAGE_KEY = "slate.java-package";
const FORMATS: ReadonlyArray<{ id: MessageFormat; label: string; files: string }> = [
  { id: "react", label: "React", files: m.texts_files_react() },
  { id: "tabris", label: "Tabris", files: m.texts_files_tabris() },
];
const CONTROLS = "flex flex-wrap justify-end items-center gap-2 [&_label]:flex [&_label]:items-center [&_label]:gap-1.5 [&_label]:text-muted [&_label]:text-sm";

type LanguageOf = (format: MessageFormat) => string;
interface ReadFile {
  format: MessageFormat;
  language: string;
  messages: Record<string, string>;
}

/** Reads a file; its name tells the language, `fallback` the one of a file without it. */
async function readMessages(file: File, fallback: LanguageOf): Promise<ReadFile> {
  const format: MessageFormat = /\.json$/i.test(file.name) ? "react" : "tabris";
  const suffix = /_([a-z]{2}(?:_[A-Z]{2})?)\.\w+$/.exec(file.name)?.[1];
  const language = suffix && LANGUAGE.test(suffix) ? suffix : (messagesLanguage(file.name) ?? fallback(format));
  const text = await file.text();
  return { format, language, messages: format === "react" ? parseMessagesJson(text) : parseProperties(text) };
}

/** Takes the texts of the files into the design; returns what was taken. */
async function importMessages(editor: Editor, files: File[], fallback: LanguageOf): Promise<string> {
  const source = sourceLanguage(editor.doc);
  const read = await Promise.all(files.map((file) => readMessages(file, fallback)));
  // The file in the language of the design tells which key the app has for a text.
  read.sort((a, b) => Number(b.language === source) - Number(a.language === source));
  const taken: string[] = [];
  editor.update((doc) => {
    for (const { format, language, messages } of read) {
      const { used, matched } = takeMessages(doc, format, language, messages);
      taken.push(m.texts_imported({ language: languageName(language), count: used }) + (matched > 0 ? `, ${m.texts_imported_keys({ count: matched })}` : ""));
    }
  });
  return taken.join(" · ");
}

function packageField(): HTMLInputElement {
  const field = el("input", "input input-sm");
  Object.assign(field, {
    value: safeLocalStorage()?.getItem(PACKAGE_KEY) ?? "",
    placeholder: "app.language",
    spellcheck: false,
    title: m.texts_java_package_title(),
    pattern: "[a-z_][\\w]*(\\.[a-z_][\\w]*)*",
  });
  field.setAttribute("aria-label", m.texts_java_package());
  field.addEventListener("change", () => safeLocalStorage()?.setItem(PACKAGE_KEY, field.value.trim()));
  return field;
}

function fileRow(label: string, hint: string, ...controls: HTMLElement[]): HTMLElement {
  const text = el("span", SETTINGS_LABEL, label);
  text.append(el("small", "", hint));
  const row = el("div", SETTINGS_ROW);
  row.append(text, ...controls);
  return row;
}

export interface MessageFilesCard {
  draw(): HTMLElement;
}

export function createMessageFilesCard(editor: Editor, toast: Toast): MessageFilesCard {
  /** The language somebody chose for files that name none. */
  const chosen: Partial<Record<MessageFormat, string>> = {};
  const languages = (): string[] => [sourceLanguage(editor.doc), ...targetLanguages(editor.doc)];
  const fallbackOf: LanguageOf = (format) => {
    const language = chosen[format];
    return language && languages().includes(language) ? language : defaultFileLanguage(editor.doc, format);
  };

  const download = (format: MessageFormat, javaPackage: string): void => {
    const files = messageFiles(editor.doc, format, { fallback: fallbackOf(format), javaPackage });
    const name = `${(editor.doc.name || "design").replace(/[^\w.-]+/g, "-")}-${format}-messages.zip`;
    downloadFile(name, new Blob([zipFiles(files)], { type: "application/zip" }));
    toast(m.texts_exported({ files: files.map((file) => file.name).join(", ") }), "success");
  };

  const formatRow = ({ id, label, files }: (typeof FORMATS)[number]): HTMLElement => {
    const unnamed = el("label", "", m.texts_unnamed());
    unnamed.append(languageSelect(m.texts_unnamed_of({ format: label }), languages(), fallbackOf(id), (language) => (chosen[id] = language)));
    const javaPackage = id === "tabris" ? packageField() : null;
    const controls = el("span", CONTROLS);
    controls.append(
      unnamed,
      ...(javaPackage ? [javaPackage] : []),
      glyphButton("btn btn-outline btn-sm", "download", m.texts_download(), m.texts_download_of({ format: label }), () => {
        if (!javaPackage || javaPackage.reportValidity()) download(id, javaPackage?.value.trim() ?? "");
      }),
    );
    return fileRow(label, files, controls);
  };

  const importRow = (): HTMLElement => {
    const picker = el("input", "hidden");
    Object.assign(picker, { type: "file", multiple: true, accept: ".json,.properties" });
    picker.setAttribute("aria-label", m.texts_import_label());
    picker.addEventListener("change", () => {
      const files = [...(picker.files ?? [])];
      picker.value = "";
      if (files.length === 0) return;
      importMessages(editor, files, fallbackOf).then(
        (taken) => toast(taken, "success"),
        (cause: unknown) => toast(m.texts_import_failed({ error: errorMessage(cause) }), "error"),
      );
    });
    const choose = glyphButton("btn btn-outline btn-sm", "upload", m.texts_import(), m.texts_import(), () => picker.click());
    return fileRow(m.texts_app_files(), m.texts_app_files_hint(), picker, choose);
  };

  return {
    draw() {
      const card = el("section", "pt-3 pb-1.5 px-4 border border-base-300 rounded-xl bg-base-200");
      card.append(el("h2", "mt-0 mb-1 mx-0 text-base font-[650]", m.texts_files()), ...FORMATS.map(formatRow), importRow());
      return card;
    },
  };
}
