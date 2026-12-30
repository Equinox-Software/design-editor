// Translation catalogs: Java/Tabris resource bundles (.properties, as NLS and
// ResourceBundle use) and React messages.json files, read into one flat map of
// message keys for the design previews.

export type Messages = Record<string, string>;

/** A language the way the names of message files spell it: "de" or "de_AT". */
export const LANGUAGE = /^[a-z]{2}(?:_[A-Z]{2})?$/;

const LANGUAGE_SUFFIX = /_([a-z]{2})(?:_[A-Z]{2})?(?=\.properties$)/;
const MESSAGE_FOLDER = /^(?:_?)(messages|i18n|locales?|lang|l10n)$/i;
const LOCALE = /^([a-z]{2})(?:[-_][a-z]{2})?$/i;

function primaryLanguage(tag: string | undefined): string | null {
  if (!tag) return null;
  const match = tag.match(LOCALE);
  return match ? match[1].toLowerCase() : null;
}

/** `key = value` lines with \uXXXX escapes and continuation lines. */
export function parseProperties(source: string): Messages {
  const texts: Messages = {};
  for (const line of source.replace(/\\\r?\n\s*/g, "").split(/\r?\n/)) {
    const match = line.match(/^\s*([^#!\s=:][^=:\s]*)\s*[=:]?\s*(.*)$/);
    if (match) {
      texts[match[1]] = match[2]
        .replace(/\\u([0-9a-fA-F]{4})/g, (_all, code: string) => String.fromCharCode(Number.parseInt(code, 16)))
        .replace(/\\n/g, "\n")
        .replace(/\\(.)/g, "$1");
    }
  }
  return texts;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Reads a messages JSON file into flat dot keys. Handles flat maps, nested
 * objects (i18next- or messages.json-style) and react-intl message descriptors
 * such as `{ "defaultMessage": "Plant name" }`.
 */
export function parseMessagesJson(source: string): Messages {
  const value: unknown = JSON.parse(source);
  const out: Messages = {};
  const visit = (entry: unknown, prefix: string): void => {
    if (typeof entry === "string") {
      if (prefix) out[prefix] = entry;
      return;
    }
    if (!isPlainObject(entry)) return;
    if (typeof entry.defaultMessage === "string") {
      const key = prefix || (typeof entry.id === "string" ? entry.id : "");
      if (key) out[key] = entry.defaultMessage;
      return;
    }
    if (typeof entry.message === "string" && Object.keys(entry).every((key) => ["id", "message", "description"].includes(key))) {
      const key = prefix || (typeof entry.id === "string" ? entry.id : "");
      if (key) out[key] = entry.message;
      return;
    }
    for (const [key, child] of Object.entries(entry)) visit(child, prefix ? `${prefix}.${key}` : key);
  };
  // i18next resource files wrap their namespace in "translation".
  const root = isPlainObject(value) && Object.keys(value).length === 1 && isPlainObject(value.translation) ? value.translation : value;
  visit(root, "");
  return out;
}

/** React-compatible messages.json: flat keys, sorted, pretty printed. */
export function messagesToJson(messages: Messages): string {
  const sorted: Messages = {};
  for (const key of Object.keys(messages).sort()) sorted[key] = messages[key];
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

function escapeProperties(value: string, isKey = false): string {
  let out = "";
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    const code = char.charCodeAt(0);
    if (char === "\\") out += "\\\\";
    else if (char === "\n") out += "\\n";
    else if (char === "\r") out += "\\r";
    else if (char === "\t") out += "\\t";
    else if (char === " " && (isKey || index === 0)) out += "\\ ";
    else if ((isKey && /[=:#!]/.test(char)) || code < 0x20 || code > 0x7e) out += `\\u${code.toString(16).toUpperCase().padStart(4, "0")}`;
    else out += char;
  }
  return out;
}

/** Java/Tabris resource bundle text (ISO-8859-1 safe with \\uXXXX escapes). */
export function messagesToProperties(messages: Messages): string {
  return `${Object.keys(messages)
    .sort()
    .map((key) => `${escapeProperties(key, true)}=${escapeProperties(messages[key])}`)
    .join("\n")}\n`;
}

function localeFromFolder(path: string): string | null {
  const parts = path.replaceAll("\\", "/").split("/").slice(0, -1);
  for (let index = 0; index < parts.length - 1; index += 1) {
    if (MESSAGE_FOLDER.test(parts[index])) {
      const locale = primaryLanguage(parts[index + 1]);
      if (locale) return locale;
    }
  }
  return null;
}

/** The language of a messages file, or null for the default catalog. */
export function messagesLanguage(path: string): string | null {
  const normalized = path.replaceAll("\\", "/");
  const base = normalized.slice(normalized.lastIndexOf("/") + 1);
  if (/\.properties$/i.test(base)) {
    const suffix = normalized.match(LANGUAGE_SUFFIX);
    if (suffix) return primaryLanguage(suffix[1]);
    return localeFromFolder(normalized);
  }
  if (/\.json$/i.test(base)) {
    const match = base.match(/^(?:messages|translations?)(?:[._-]([a-z]{2}(?:[-_][a-z]{2})?))?\.json$/i);
    if (!match) return null;
    return primaryLanguage(match[1]) ?? localeFromFolder(normalized);
  }
  return null;
}

/** Whether a codebase file is an i18n catalog for forms or pages. */
export function isMessageFile(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  const base = normalized.slice(normalized.lastIndexOf("/") + 1);
  if (/\.properties$/i.test(base)) {
    const folder = normalized
      .slice(0, normalized.lastIndexOf("/"))
      .split("/")
      .some((part) => MESSAGE_FOLDER.test(part));
    return folder || /^(messages|translations?|labels)(?:[._-][\w-]+)?\.properties$/i.test(base);
  }
  return /^(messages|translations?)(?:[._-][\w-]+)?\.json$/i.test(base);
}

function parseByExtension(path: string, text: string): Messages {
  return /\.json$/i.test(path) ? parseMessagesJson(text) : parseProperties(text);
}

/**
 * Merges message catalogs: the default files first, then the chosen language on
 * top. Broken files are skipped so one bad translation file never blocks a
 * screen.
 */
export function mergeMessageFiles(paths: string[], language: string, read: (path: string) => string): Messages {
  const chosen = paths.filter((path) => {
    if (!/\.properties$/i.test(path) && !isMessageFile(path)) return false;
    const locale = messagesLanguage(path);
    return locale === null || locale === language;
  });
  const merged: Messages = {};
  const ordered = chosen.toSorted((a, b) => {
    const left = messagesLanguage(a) === null ? 0 : 1;
    const right = messagesLanguage(b) === null ? 0 : 1;
    return left - right || a.localeCompare(b);
  });
  for (const path of ordered) {
    try {
      Object.assign(merged, parseByExtension(path, read(path)));
    } catch {
      // Skip a malformed catalog instead of failing the screen.
    }
  }
  return merged;
}
