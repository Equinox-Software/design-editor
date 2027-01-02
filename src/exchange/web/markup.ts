// Elements of a page, and how they are written as JSX and as HTML.

import { escapeHtml } from "../../shared/text.ts";
import { Code, INDENT, type JsValue, jsCode, LINE_WIDTH } from "./js-code.ts";

/** Strings are plain texts, `true` is an attribute without a value, and `js` only makes sense in JSX. */
export type Attribute = string | true | { js: JsValue };

export interface Element {
  tag: string;
  attributes: Record<string, Attribute | undefined>;
  children: Content[];
}
export type Content = Element | string;

export const element = (tag: string, attributes: Element["attributes"] = {}, children: Content[] = []): Element => ({ tag, attributes, children });

/** A text with its line breaks. */
export const textContent = (text: string, lineBreak: string): Content[] =>
  text.split("\n").flatMap((line, at): Content[] => [...(at > 0 ? [element(lineBreak)] : []), ...(line ? [line] : [])]);

interface Syntax {
  attribute(name: string, value: Attribute, indent: string): string;
  text(text: string): string;
  /** How an element without content ends. */
  closing(tag: string, start: string): string;
  /** Whether a text may stand on a line of its own. */
  isTrimmed(text: string): boolean;
}

const VOID = new Set(["br", "img", "input", "hr"]);

const html: Syntax = {
  attribute: (name, value) => (value === true ? name : `${name}="${escapeHtml(typeof value === "string" ? value : String(value.js))}"`),
  text: escapeHtml,
  closing: (tag, start) => (VOID.has(tag) ? `${start}>` : `${start}></${tag}>`),
  isTrimmed: () => true,
};

const isPlainText = (text: string): boolean => !/[{}<>&]|^\s|\s$|\s{2}/.test(text);

const jsx: Syntax = {
  attribute(name, value, indent) {
    if (value === true) return name;
    if (typeof value === "string") return /["\\&\n]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`;
    return `${name}={${jsCode(value.js, indent, indent.length + name.length + 4)}}`;
  },
  text: (text) => (isPlainText(text) ? text : `{${JSON.stringify(text)}}`),
  closing: (_tag, start) => `${start} />`,
  isTrimmed: isPlainText,
};

const isMixed = (children: Content[]): boolean => children.some((child) => typeof child === "string");

function write(content: Content, indent: string, syntax: Syntax, isInline: boolean): string {
  if (typeof content === "string") return syntax.text(content);
  const { tag, children } = content;
  const attributes = Object.entries(content.attributes).flatMap(([name, value]) => (value === undefined ? [] : [{ name, value }]));
  const single = attributes.map(({ name, value }) => syntax.attribute(name, value, indent));
  const start = [`<${tag}`, ...single].join(" ");
  const fits = isInline || (indent.length + start.length < LINE_WIDTH && !start.includes("\n"));
  const inner = indent + INDENT;
  const open =
    fits || attributes.length === 0 ? start : [`<${tag}`, ...attributes.map(({ name, value }) => inner + syntax.attribute(name, value, inner))].join("\n");
  const isBroken = open !== start;
  if (children.length === 0) return isBroken ? syntax.closing(tag, `${open}\n${indent}`).replace(/\n( *) \/>$/, "\n$1/>") : syntax.closing(tag, open);
  const opening = isBroken ? `${open}\n${indent}>` : `${open}>`;
  const closing = `</${tag}>`;
  if (isInline || isMixed(children)) {
    const inside = children.map((child) => write(child, inner, syntax, true)).join("");
    const isShort = !opening.includes("\n") && indent.length + opening.length + inside.length + closing.length <= LINE_WIDTH;
    const canBreak = children.every((child) => typeof child !== "string" || syntax.isTrimmed(child));
    return isInline || isShort || !canBreak || tag === "textarea" ? opening + inside + closing : `${opening}\n${inner}${inside}\n${indent}${closing}`;
  }
  return [opening, ...children.map((child) => inner + write(child, inner, syntax, false)), indent + closing].join("\n");
}

export const jsxText = (root: Element, indent: string): string => write(root, indent, jsx, false);
export const htmlText = (root: Element): string => write(root, "", html, false);

export const js = (value: JsValue): { js: JsValue } => ({ js: value });
export const code = (text: string): { js: JsValue } => ({ js: new Code(text) });
/** An element as the value of an attribute. */
export const elementCode = (root: Element): Code => new Code(write(root, "", jsx, true));
