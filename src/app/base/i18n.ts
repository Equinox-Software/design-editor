// Paraglide locale helpers for the interface language.

import { getLocale, getTextDirection, isLocale, setLocale, locales, type Locale } from "../../paraglide/runtime.js";
import { m } from "../../paraglide/messages.js";

export { m, locales, getLocale, type Locale };

/** The name of a language in that language. */
const ownName = (locale: Locale): string => new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;

export function applyLanguageToDocument(doc: Document = document): void {
  const locale = getLocale();
  doc.documentElement.lang = locale;
  doc.documentElement.dir = getTextDirection(locale);
}

function switchLanguage(locale: string): void {
  if (!isLocale(locale) || locale === getLocale()) return;
  void setLocale(locale);
}

/** A language picker for the settings panel. */
export function createLanguageSelect(): HTMLSelectElement {
  const select = document.createElement("select");
  select.className = "select select-sm";
  select.setAttribute("aria-label", m.language());
  select.title = m.language_title();
  for (const locale of locales) {
    const option = document.createElement("option");
    option.value = locale;
    option.textContent = ownName(locale);
    select.appendChild(option);
  }
  select.value = getLocale();
  select.addEventListener("change", () => switchLanguage(select.value));
  return select;
}
