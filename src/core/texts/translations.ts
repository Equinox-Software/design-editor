// The texts of a design in several languages. Every text has a key; the design
// itself holds the texts of one language, the others are kept beside it. Writes
// the files React (react-intl) and Java/Tabris (NLS) apps load. Pure data, no DOM.

import { LANGUAGE, messagesToJson, messagesToProperties, type Messages } from "../format/i18n.ts";
import { formContext } from "../jsonforms/controls.ts";
import { refreshControlNode, refreshLabelNode } from "../jsonforms/nodes.ts";
import { redrawModuleElement, refreshUiModule } from "../jsonforms/ui-module.ts";
import { textOfNode, type DesignDoc, type DesignNode } from "../design/model.ts";
import { screenIdOf } from "../flow/flow.ts";
import { walkNodes } from "../design/tree.ts";

const DEFAULT_LANGUAGE = "en";

export interface TextRow {
  key: string;
  /** The text in the language of the design. */
  source: string;
  /** Layers that show it; none for the texts of forms. */
  nodeIds: string[];
  screen: string;
}

export interface TextFile {
  name: string;
  text: string;
}

/** The language the texts on the canvas are written in. */
export const sourceLanguage = (doc: DesignDoc): string => doc.i18n?.language ?? DEFAULT_LANGUAGE;

/** The languages beside that of the design. */
export const targetLanguages = (doc: DesignDoc): string[] => Object.keys(doc.i18n?.texts ?? {}).sort();

/** The name of a language, written in `locale`. */
export function languageName(language: string, locale = "en"): string {
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(language.replace("_", "-")) ?? language;
  } catch {
    return language;
  }
}

/** "de-at" and "de_AT" as the "de_AT" that file names use; null when it is no language. */
export function readLanguage(value: string): string | null {
  const [language, region] = value.trim().split(/[-_]/);
  const read = region ? `${language.toLowerCase()}_${region.toUpperCase()}` : language.toLowerCase();
  return LANGUAGE.test(read) ? read : null;
}

const words = (text: string): string[] =>
  text
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
const upper = (word: string): string => word[0].toUpperCase() + word.slice(1);

/** A key both apps can use, also as a Java field: `LoginPage_forgotPassword`. */
export function suggestKey(screen: string, name: string): string {
  const where = words(screen).slice(0, 4).map(upper).join("") || "Screen";
  const [first = "text", ...rest] = words(name).slice(0, 5);
  return `${/^\d/.test(where) ? "_" : ""}${where}_${first[0].toLowerCase()}${first.slice(1)}${rest.map(upper).join("")}`;
}

/** Numbers and symbols read the same everywhere. */
const hasWords = (text: string): boolean => /\p{L}/u.test(text.replace(/\{\w+\}/g, ""));

interface TextLayer {
  node: DesignNode;
  screen: string;
}

function textLayers(doc: DesignDoc): TextLayer[] {
  const found: TextLayer[] = [];
  const visit = (node: DesignNode, screen: string): void => {
    // The layers of a form control are drawn from its schema and messages.
    if (node.jsonforms?.type === "Control") return;
    if (node.type === "text" && !node.jsonforms && hasWords(textOfNode(node))) found.push({ node, screen });
    for (const child of node.children) {
      const isDrawnLabel = node.jsonforms !== undefined && (child.name === "Header" || (child.name === "Label" && child.type === "text")) && !child.jsonforms;
      if (!isDrawnLabel) visit(child, screen);
    }
  };
  for (const root of doc.root) visit(root, root.type === "frame" ? screenIdOf(root) : doc.name);
  return found;
}

/**
 * All texts with their keys, in the order of the design. Layers with the same key
 * and text share a row. Where a key stands for two texts, the first layer keeps it
 * and the others get one of their own.
 */
export function textRows(doc: DesignDoc): TextRow[] {
  const layers = textLayers(doc);
  const byId = new Map(layers.map(({ node }) => [node.id, node]));
  const rows = new Map<string, TextRow>();
  const place = (wanted: string, { node, screen }: TextLayer): string => {
    const source = textOfNode(node);
    let key = wanted;
    for (let count = 2; rows.has(key) && rows.get(key)!.source !== source; count += 1) key = `${wanted}${count}`;
    const row = rows.get(key);
    if (row) row.nodeIds.push(node.id);
    else rows.set(key, { key, source, nodeIds: [node.id], screen });
    return key;
  };
  for (const [key, source] of Object.entries(doc.jsonforms?.messages ?? {})) rows.set(key, { key, source, nodeIds: [], screen: "Form" });
  const open: TextLayer[] = [];
  // The main version of a component keeps its key when a copy has another text.
  for (const layer of [...layers.filter(({ node }) => node.part === undefined), ...layers.filter(({ node }) => node.part !== undefined)]) {
    if (layer.node.textKey) place(layer.node.textKey, layer);
    else open.push(layer);
  }
  // Copies of a component share the text of the main version, whichever comes first.
  const parts = new Map<string, string>();
  const originOf = ({ node }: TextLayer): string => {
    const main = node.part === undefined ? undefined : byId.get(node.part);
    return main && textOfNode(main) === textOfNode(node) ? main.id : node.id;
  };
  for (const layer of open) {
    const origin = originOf(layer);
    const own = byId.get(origin)?.textKey ?? parts.get(origin) ?? suggestKey(layer.screen, layer.node.name);
    const key = place(own, layer);
    if (!parts.has(origin)) parts.set(origin, key);
  }
  const order = new Map(layers.map(({ node }, index) => [node.id, index]));
  const first = (row: TextRow): number => order.get(row.nodeIds[0]) ?? layers.length;
  return [...rows.values()].sort((a, b) => first(a) - first(b));
}

/** The texts of one language by key, without those that are missing. */
export function messagesIn(doc: DesignDoc, language: string, rows = textRows(doc)): Messages {
  const texts = doc.i18n?.texts[language] ?? {};
  const isSource = language === sourceLanguage(doc);
  return Object.fromEntries(rows.flatMap(({ key, source }) => (isSource ? [[key, source]] : texts[key] ? [[key, texts[key]]] : [])));
}

export function missingTexts(doc: DesignDoc, language: string, rows = textRows(doc)): TextRow[] {
  const texts = messagesIn(doc, language, rows);
  return rows.filter(({ key }) => texts[key] === undefined);
}

// ------------------------------------------------------------ changes

const nodesById = (doc: DesignDoc): Map<string, DesignNode> => {
  const nodes = new Map<string, DesignNode>();
  walkNodes(doc.root, (node) => void nodes.set(node.id, node));
  return nodes;
};

const setKey = (doc: DesignDoc, row: TextRow, key: string): void => {
  const nodes = nodesById(doc);
  for (const id of row.nodeIds) nodes.get(id)!.textKey = key;
};

export function addLanguage(doc: DesignDoc, language: string): void {
  if (language === sourceLanguage(doc)) return;
  doc.i18n = { language: sourceLanguage(doc), texts: { ...doc.i18n?.texts, [language]: doc.i18n?.texts[language] ?? {} } };
}

export function removeLanguage(doc: DesignDoc, language: string): void {
  if (doc.i18n) delete doc.i18n.texts[language];
}

/** Says which language the design is written in; its texts stay as they are. */
export function setSourceLanguage(doc: DesignDoc, language: string): void {
  const texts = { ...doc.i18n?.texts };
  delete texts[language];
  doc.i18n = { language, texts };
}

/** Sets a translation, or removes it when empty. The layers keep the key from then on. */
export function setTranslation(doc: DesignDoc, key: string, language: string, text: string): void {
  const row = textRows(doc).find((entry) => entry.key === key);
  if (!row) return;
  setKey(doc, row, key);
  addLanguage(doc, language);
  const texts = doc.i18n!.texts[language];
  if (text) texts[key] = text;
  else delete texts[key];
}

/** Gives a text another key; answers why that is not possible. */
export function renameKey(doc: DesignDoc, key: string, next: string): string | null {
  if (key === next) return null;
  if (!/^[A-Za-z_][\w.-]*$/.test(next)) return "A key has letters, digits, _, . and -, and starts with a letter";
  const rows = textRows(doc);
  const row = rows.find((entry) => entry.key === key);
  if (!row) return "This text is gone";
  if (row.nodeIds.length === 0) return "The keys of forms are changed in the JSONForms view";
  const taken = rows.find((entry) => entry.key === next);
  if (taken && taken.source !== row.source) return `${next} already stands for “${taken.source}”`;
  setKey(doc, row, next);
  for (const texts of Object.values(doc.i18n?.texts ?? {})) {
    if (texts[key] === undefined) continue;
    texts[next] ??= texts[key];
    delete texts[key];
  }
  return null;
}

/** The design with its texts in another language; what is not translated stays. */
export function translated(doc: DesignDoc, language: string): DesignDoc {
  if (language === sourceLanguage(doc) || !doc.i18n?.texts[language]) return doc;
  const rows = textRows(doc);
  const texts = messagesIn(doc, language, rows);
  const copy: DesignDoc = { ...doc, root: structuredClone(doc.root) };
  const nodes = nodesById(copy);
  for (const { key, nodeIds } of rows) {
    if (texts[key] === undefined) continue;
    for (const id of nodeIds) {
      const node = nodes.get(id)!;
      node.text = texts[key];
      delete node.runs;
    }
  }
  if (!doc.jsonforms?.messages) return copy;
  copy.jsonforms = { ...doc.jsonforms, messages: { ...doc.jsonforms.messages, ...texts } };
  for (const node of nodes.values()) {
    if (!node.jsonforms) continue;
    const context = formContext(copy, node.id);
    refreshLabelNode(node, context.messages);
    if (copy.jsonforms.module) redrawModuleElement(node, context);
    else refreshControlNode(node, context.dataSchema, context.messages);
  }
  refreshUiModule(copy);
  return copy;
}

// ------------------------------------------------------------ files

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
