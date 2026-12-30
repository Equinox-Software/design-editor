// The texts of a design in several languages. Every text has a key; the design
// itself holds the texts of one language, the others are kept beside it. Writes
// the files React (react-intl) and Java/Tabris (NLS) apps load. Pure data, no DOM.

import { LANGUAGE, type Messages } from "../format/i18n.ts";
import { formContext } from "../jsonforms/controls.ts";
import { redrawModuleElement, refreshUiModule } from "../jsonforms/ui-module.ts";
import { textOfNode, type DesignDoc, type DesignNode } from "../design/model.ts";
import { walkNodes } from "../design/tree.ts";
import { screenIdOf } from "../flow/screens.ts";
import { refreshControlNode, refreshLabelNode } from "../jsonforms/control-preview.ts";

const DEFAULT_LANGUAGE = "en";

export interface TextRow {
  key: string;
  /** The text in the language of the design. */
  source: string;
  /** Layers that show it; none for the texts of forms. */
  nodeIds: string[];
  screen: string;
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

export const nodesById = (doc: DesignDoc): Map<string, DesignNode> => {
  const nodes = new Map<string, DesignNode>();
  walkNodes(doc.root, (node) => void nodes.set(node.id, node));
  return nodes;
};

export const setKey = (doc: DesignDoc, row: TextRow, key: string): void => {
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
