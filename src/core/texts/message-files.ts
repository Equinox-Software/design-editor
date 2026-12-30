// The files React (react-intl) and Java/Tabris (NLS) apps load their texts from.

import type { DesignDoc } from "../design/model.ts";
import { sourceLanguage, targetLanguages, type TextRow, textRows, messagesIn, nodesById, setKey, addLanguage } from "./translations.ts";
import { type Messages, messagesToJson, messagesToProperties } from "../format/i18n.ts";

export interface TextFile {
  name: string;
  text: string;
}

export type MessageFormat = "react" | "tabris";

const placeholders = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name))];

/** ICU reads an apostrophe before a brace as the start of literal text. */
const toIcu = (text: string): string => text.replace(/'(?=[{}])/g, "''");
const fromIcu = (text: string): string => text.replace(/''/g, "'");

/** `{name}` becomes the numbered argument `String.format` fills in. */
function toFormat(text: string, source: string): string {
  const names = placeholders(source);
  if (names.length === 0) return text;
  return text.replace(/%/g, "%%").replace(/\{(\w+)\}/g, (all, name: string) => (names.includes(name) ? `%${names.indexOf(name) + 1}$s` : all));
}

function fromFormat(text: string, source: string): string {
  const names = placeholders(source);
  if (names.length === 0) return text;
  let next = 0;
  return text.replace(/%(?:(\d+)\$)?s|%%/g, (all, index?: string) => (all === "%%" ? "%" : `{${names[index ? Number(index) - 1 : next++] ?? all}}`));
}

/** The language whose texts are in the file without a language in its name. */
export function defaultFileLanguage(doc: DesignDoc, format: MessageFormat): string {
  const usual = format === "react" ? "en" : "de";
  return usual === sourceLanguage(doc) || targetLanguages(doc).includes(usual) ? usual : sourceLanguage(doc);
}

const convert = (format: MessageFormat, rows: TextRow[], texts: Messages): Messages =>
  Object.fromEntries(
    rows.flatMap(({ key, source }) => (texts[key] === undefined ? [] : [[key, format === "react" ? toIcu(texts[key]) : toFormat(texts[key], source)]])),
  );

/** One language as a single file. */
export function messageFile(doc: DesignDoc, format: MessageFormat, language = sourceLanguage(doc)): string {
  const rows = textRows(doc);
  const texts = convert(format, rows, messagesIn(doc, language, rows));
  return format === "react" ? messagesToJson(texts) : messagesToProperties(texts);
}

const JAVA_NAME = /^[A-Za-z_]\w*$/;

/** The class RAP and Tabris fill with the texts of the language of the session. */
function messagesClass(rows: TextRow[], javaPackage: string): string {
  const fields = rows
    .map(({ key }) => key)
    .filter((key) => JAVA_NAME.test(key))
    .sort();
  return `package ${javaPackage};

import org.eclipse.rap.rwt.RWT;

public class Messages {

	private static final String BUNDLE_NAME = "${javaPackage}.messages"; //$NON-NLS-1$

${fields.map((field) => `	public String ${field};`).join("\n")}

	public static Messages get() {
		return (Messages) RWT.NLS.getISO8859_1Encoded(BUNDLE_NAME, Messages.class);
	}

}
`;
}

/**
 * All languages the way the app loads them: `messages.json` with
 * `messages_de.json` beside it, or resource bundles with their `Messages.java`.
 */
export function messageFiles(doc: DesignDoc, format: MessageFormat, options: { fallback?: string; javaPackage?: string } = {}): TextFile[] {
  const fallback = options.fallback ?? defaultFileLanguage(doc, format);
  const extension = format === "react" ? "json" : "properties";
  const languages = [...new Set([fallback, sourceLanguage(doc), ...targetLanguages(doc)])];
  const files = languages.map((language) => ({
    name: `messages${language === fallback ? "" : `_${language}`}.${extension}`,
    text: messageFile(doc, format, language),
  }));
  if (format === "tabris") files.push({ name: "Messages.java", text: messagesClass(textRows(doc), options.javaPackage || "app.language") });
  return files;
}

export interface TakenMessages {
  /** Texts of the design the file has. */
  used: number;
  /** Texts that took over the key the app already has for them. */
  matched: number;
  /** Keys the design does not have. */
  unknown: number;
}

/**
 * Takes over the texts of a file of the app. Texts of the design without a key get
 * the one the app has for them when the file is in the design's own language.
 */
export function takeMessages(doc: DesignDoc, format: MessageFormat, language: string, messages: Messages): TakenMessages {
  const isSource = language === sourceLanguage(doc);
  let matched = 0;
  if (isSource) {
    const keyOf = new Map<string, string>();
    for (const [key, text] of Object.entries(messages)) if (!keyOf.has(text)) keyOf.set(text, key);
    const nodes = nodesById(doc);
    for (const row of textRows(doc)) {
      const key = keyOf.get(row.source);
      if (!key || row.nodeIds.length === 0 || messages[row.key] !== undefined || row.nodeIds.some((id) => nodes.get(id)!.textKey)) continue;
      setKey(doc, row, key);
      matched += 1;
    }
  }
  const nodes = nodesById(doc);
  let used = 0;
  if (!isSource) addLanguage(doc, language);
  const rows = textRows(doc);
  for (const { key, source, nodeIds } of rows) {
    const given = messages[key];
    if (given === undefined) continue;
    used += 1;
    const text = format === "react" ? fromIcu(given) : fromFormat(given, source);
    if (!isSource) {
      if (nodeIds.length > 0) for (const id of nodeIds) nodes.get(id)!.textKey = key;
      doc.i18n!.texts[language][key] = text;
    } else if (nodeIds.length === 0) doc.jsonforms!.messages![key] = text;
    else if (text !== source) {
      for (const id of nodeIds) {
        const node = nodes.get(id)!;
        node.textKey = key;
        node.text = text;
        delete node.runs;
      }
    }
  }
  return { used, matched, unknown: Object.keys(messages).length - used };
}

/** The texts of a design in one language as messages.json or messages.properties. */
export function exportI18n(doc: DesignDoc, format = "json", language = sourceLanguage(doc)): string {
  if (textRows(doc).length === 0) throw new Error("the design has no texts");
  if (language !== sourceLanguage(doc) && !targetLanguages(doc).includes(language)) throw new Error(`the design has no texts in "${language}"`);
  const normalized = format.trim().toLowerCase();
  if (["json", "messages.json", "react", "react-intl", "intl"].includes(normalized)) return messageFile(doc, "react", language);
  if (["properties", "messages.properties", "java", "tabris", "bundle", "resource"].includes(normalized)) return messageFile(doc, "tabris", language);
  throw new Error(`unknown i18n format "${format}" - use json or properties`);
}
