// The languages of the design: the one it is written in, and how far each other one is translated.

import type { Editor } from "../../core/editing/state.ts";
import {
  addLanguage,
  missingTexts,
  readLanguage,
  removeLanguage,
  setSourceLanguage,
  sourceLanguage,
  targetLanguages,
  type TextRow,
} from "../../core/texts/translations.ts";
import { m } from "../../paraglide/messages.js";
import type { Toast } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { type Glyph, showGlyph } from "../../ui/glyphs.ts";
import { byName, languageName, languageSelect, SUGGESTED } from "./language-names.ts";

export interface LanguagesHooks {
  toast: Toast;
  /** Shows the design in a language. */
  preview: (language: string) => void;
}

const CHIP = "flex items-center gap-2 py-1 pr-1.5 pl-2.75 border border-base-300 rounded-lg bg-base-200";
const PROGRESS = "appearance-none w-16 h-1.25 border-0 rounded-sm overflow-hidden bg-base-content/14 [&::-webkit-progress-bar]:bg-transparent";
const PROGRESS_DONE = "[&::-webkit-progress-value]:bg-success [&::-moz-progress-bar]:bg-success";
const PROGRESS_OPEN = "[&::-webkit-progress-value]:bg-warning [&::-moz-progress-bar]:bg-warning";

function writtenIn(editor: Editor, source: string): HTMLElement {
  const languages = [...new Set([...SUGGESTED, source])].sort(byName);
  const label = el("label", "flex items-center gap-2");
  label.append(
    m.texts_written_in(),
    languageSelect(m.texts_design_language(), languages, source, (language) => editor.update((doc) => setSourceLanguage(doc, language))),
  );
  return label;
}

function languageChip(editor: Editor, language: string, rows: TextRow[], hooks: LanguagesHooks): HTMLElement {
  const name = languageName(language);
  const total = rows.length;
  const done = total - missingTexts(editor.doc, language, rows).length;
  const bar = el("progress", `${PROGRESS} ${done === total ? PROGRESS_DONE : PROGRESS_OPEN}`);
  Object.assign(bar, { max: Math.max(1, total), value: done });
  bar.setAttribute("aria-label", m.texts_progress({ language: name, done, total }));
  const action = (glyph: Glyph, label: string, run: () => void): HTMLElement => {
    const node = button("btn btn-link btn-xs", "", run);
    showGlyph(node, glyph, label);
    return node;
  };
  const remove = (): void => {
    editor.update((doc) => removeLanguage(doc, language));
    hooks.toast(m.texts_removed({ language: name }));
  };
  const chip = el("div", CHIP);
  chip.append(
    el("strong", "font-semibold", name),
    el("span", "text-muted text-sm tabular-nums", `${done} / ${total}`),
    bar,
    action("play", m.texts_preview_in({ language: name }), () => hooks.preview(language)),
    action("trash", m.texts_remove({ language: name }), remove),
  );
  return chip;
}

/** The language somebody typed by its name or its code, or what is wrong with it. */
function readTyped(typed: string, source: string, targets: string[]): { language: string } | { problem: string } {
  const language = SUGGESTED.find((entry) => languageName(entry).toLowerCase() === typed) ?? readLanguage(typed);
  if (!language) return { problem: m.texts_code_wrong() };
  if (language === source) return { problem: m.texts_code_source() };
  return targets.includes(language) ? { problem: m.texts_code_known() } : { language };
}

function addForm(editor: Editor, source: string, targets: string[]): HTMLElement {
  const input = el("input", "input input-sm");
  Object.assign(input, { type: "text", placeholder: m.texts_language_example(), autocomplete: "off", spellcheck: false });
  input.setAttribute("aria-label", m.texts_language_to_add());
  input.setAttribute("list", "texts-known-languages");
  input.addEventListener("input", () => input.setCustomValidity(""));
  const known = el("datalist");
  known.id = "texts-known-languages";
  known.append(
    ...SUGGESTED.filter((language) => language !== source && !targets.includes(language)).map((language) => new Option(languageName(language), language)),
  );
  const add = el("button", "btn btn-outline btn-sm");
  showGlyph(add, "plus", m.texts_add_language());
  add.type = "submit";
  const form = el("form", "flex items-center gap-1.5 m-0");
  form.append(input, known, add);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const read = readTyped(input.value.trim().toLowerCase(), source, targets);
    if ("language" in read) return editor.update((doc) => addLanguage(doc, read.language));
    input.setCustomValidity(read.problem);
    input.reportValidity();
  });
  return form;
}

export function languageParts(editor: Editor, rows: TextRow[], hooks: LanguagesHooks): HTMLElement[] {
  const source = sourceLanguage(editor.doc);
  const targets = targetLanguages(editor.doc);
  return [writtenIn(editor, source), ...targets.map((language) => languageChip(editor, language, rows, hooks)), addForm(editor, source, targets)];
}
