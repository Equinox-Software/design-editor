// The languages the view offers, by the name people know them by.

import { languageName as languageNameIn } from "../../core/texts/translations.ts";
import { getLocale } from "../../paraglide/runtime.js";
import { el } from "../../ui/dom.ts";

export const SUGGESTED = ["cs", "da", "de", "en", "es", "fr", "hu", "it", "nl", "pl", "pt", "sk", "sl", "sv"];

export const languageName = (language: string): string => languageNameIn(language, getLocale());

export const byName = (a: string, b: string): number => languageName(a).localeCompare(languageName(b));

export function languageSelect(label: string, languages: string[], value: string, change: (language: string) => void): HTMLSelectElement {
  const select = el("select", "select select-sm");
  select.setAttribute("aria-label", label);
  select.append(...languages.map((language) => new Option(languageName(language), language, false, language === value)));
  select.addEventListener("change", () => change(select.value));
  return select;
}
