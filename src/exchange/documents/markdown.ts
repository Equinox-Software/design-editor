// A small, dependency-free Markdown renderer for the Docs tab and comments.
// It covers the CommonMark core - headings (ATX and setext), paragraphs with
// hard breaks, fenced and indented code, blockquotes, nested lists with task
// items, tables with alignment, rules, links, images, autolinks and the usual
// inline emphasis - and escapes every piece of text, so a document can never
// inject markup. Raw HTML is shown as text on purpose.
//
// Mermaid blocks are handed to an optional renderer; without one they stay a
// normal code block.

import { escapeHtml } from "../../shared/text.ts";
import { highlightHtml, languageNamed } from "../code/highlight.ts";
import { renderInline, renderLines } from "./markdown-inline.ts";

export interface MarkdownOptions {
  /** Renders a ```mermaid block. Return null to show the source instead. */
  mermaid?: (source: string) => string | null;
}

const FENCE = /^(`{3,}|~{3,})\s*(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const RULE = /^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/;
const QUOTE = /^>\s?/;
const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?[\s:|-]+\|[\s:|-]*$/;

interface ListItem {
  indent: number;
  ordered: boolean;
  marker: string;
  content: string;
}

function matchList(line: string): ListItem | null {
  const match = line.match(LIST);
  if (!match) return null;
  return {
    indent: match[1].replace(/\t/g, "  ").length,
    ordered: /\d/.test(match[2]),
    marker: match[2],
    content: match[3],
  };
}

function languageOf(info: string): string {
  return info
    .trim()
    .split(/\s+/)[0]
    .replace(/[^\w-]/g, "");
}

function codeBlock(code: string, language: string): string {
  const known = languageNamed(language);
  return `<pre><code${language ? ` class="language-${language}"` : ""}>${known ? highlightHtml(code, known) : escapeHtml(code)}</code></pre>`;
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function cellAlign(separator: string): "left" | "center" | "right" | null {
  const trimmed = separator.trim();
  if (!/^:?-+:?$/.test(trimmed)) return null;
  if (trimmed.startsWith(":") && trimmed.endsWith(":")) return "center";
  if (trimmed.endsWith(":")) return "right";
  if (trimmed.startsWith(":")) return "left";
  return null;
}

function isTableStart(lines: string[], index: number): boolean {
  return lines[index].includes("|") && index + 1 < lines.length && TABLE_SEPARATOR.test(lines[index + 1]) && lines[index + 1].includes("-");
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index];
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || matchList(line) !== null;
}

/** Removes the `<p>` wrapper of an item's first paragraph, keeping what follows. */
function unwrapParagraph(html: string): string {
  const match = html.match(/^<p>([\s\S]*?)<\/p>\n?([\s\S]*)$/);
  return match ? `${match[1]}${match[2]}` : html;
}

/** The lines of each item of a list, moved to the left by the indent of the list. */
function readItems(lines: string[], start: number, base: number): { items: string[][]; next: number } {
  const items: string[][] = [];
  let index = start;
  for (; index < lines.length; index += 1) {
    const line = lines[index];
    const item = matchList(line);
    if (item && item.indent === base) items.push([item.content]);
    else if (item && item.indent > base) items.at(-1)!.push(line.slice(base + 2));
    else if (line.trim() === "") {
      const following = lines[endOf(lines, index, (other) => other.trim() === "")];
      const indent = following === undefined ? undefined : matchList(following)?.indent;
      if (indent === undefined || indent < base) break;
      items.at(-1)!.push("");
    } else if (/^\s+/.test(line)) items.at(-1)!.push(line.slice(Math.min(base + 2, line.match(/^\s*/)![0].length)));
    else break;
  }
  return { items, next: index };
}

function renderItem([first, ...rest]: string[], options: MarkdownOptions): string {
  const [, box, text] = first.match(/^\[([ xX])\]\s+(.*)$/) ?? [];
  const task = box ? `<input type="checkbox" disabled${box === " " ? "" : " checked"} /> ` : "";
  return `<li>${task}${unwrapParagraph(renderBlocks([text ?? first, ...rest], options))}</li>`;
}

/** What a block becomes, and the line after it. */
interface Block {
  html: string;
  next: number;
}

/** Reads the block that starts at a line; null when another kind of block starts there. */
type ReadBlock = (lines: string[], at: number, options: MarkdownOptions) => Block | null;

/** The first line from `at` on that does not belong to a block any more. */
function endOf(lines: string[], at: number, belongs: (line: string, index: number) => boolean): number {
  let end = at;
  while (end < lines.length && belongs(lines[end], end)) end += 1;
  return end;
}

const readFence: ReadBlock = (lines, at, options) => {
  const fence = lines[at].match(FENCE);
  if (!fence) return null;
  const [, marker, info] = fence;
  const closing = new RegExp(`^${marker[0]}{${marker.length},}\\s*$`);
  const end = endOf(lines, at + 1, (line) => !closing.test(line));
  const source = lines.slice(at + 1, end).join("\n");
  const language = languageOf(info);
  const diagram = language === "mermaid" ? options.mermaid?.(source) : null;
  return { html: diagram ? `<div class="mermaid-block">${diagram}</div>` : codeBlock(source, language), next: end + 1 };
};

const readIndentedCode: ReadBlock = (lines, at) => {
  if (!/^ {4,}\S/.test(lines[at])) return null;
  const next = endOf(lines, at, (line) => line.trim() === "" || /^ {4,}/.test(line));
  const code = lines.slice(at, next).map((line) => line.replace(/^ {4}/, ""));
  while (code.at(-1)?.trim() === "") code.pop();
  return { html: codeBlock(code.join("\n"), ""), next };
};

const readHeading: ReadBlock = (lines, at) => {
  const heading = lines[at].match(HEADING);
  if (!heading) return null;
  const level = heading[1].length;
  const text = heading[2].replace(/\s+#+\s*$/, "").trim();
  return { html: `<h${level}>${renderInline(text)}</h${level}>`, next: at + 1 };
};

const readRule: ReadBlock = (lines, at) => (RULE.test(lines[at]) ? { html: "<hr />", next: at + 1 } : null);

const readQuote: ReadBlock = (lines, at, options) => {
  const next = endOf(lines, at, (line) => QUOTE.test(line));
  if (next === at) return null;
  const quoted = lines.slice(at, next).map((line) => line.replace(QUOTE, ""));
  return { html: `<blockquote>${renderBlocks(quoted, options)}</blockquote>`, next };
};

const readTable: ReadBlock = (lines, at) => {
  if (!isTableStart(lines, at)) return null;
  const aligns = cells(lines[at + 1]).map(cellAlign);
  const next = endOf(lines, at + 2, (line) => line.includes("|"));
  const renderRow = (tag: string, line: string): string => {
    const row = cells(line).map((text, column) => `<${tag}${aligns[column] ? ` class="align-${aligns[column]}"` : ""}>${renderInline(text)}</${tag}>`);
    return `<tr>${row.join("")}</tr>`;
  };
  const body = lines.slice(at + 2, next).map((line) => renderRow("td", line));
  return { html: `<table><thead>${renderRow("th", lines[at])}</thead><tbody>${body.join("")}</tbody></table>`, next };
};

const readList: ReadBlock = (lines, at, options) => {
  const first = matchList(lines[at]);
  if (!first) return null;
  const { items, next } = readItems(lines, at, first.indent);
  const number = first.ordered ? Number.parseInt(first.marker, 10) : 1;
  const tag = first.ordered ? "ol" : "ul";
  return { html: `<${tag}${number === 1 ? "" : ` start="${number}"`}>${items.map((item) => renderItem(item, options)).join("")}</${tag}>`, next };
};

const UNDERLINE = /^(?:=+|-+)\s*$/;

/** A paragraph, or the heading it is when a line of "=" or "-" follows. */
function readParagraph(lines: string[], at: number): Block {
  const end = endOf(lines, at + 1, (line, index) => line.trim() !== "" && !isBlockStart(lines, index) && !UNDERLINE.test(line));
  const text = renderLines(lines.slice(at, end));
  const underline = end < lines.length && UNDERLINE.test(lines[end]) ? lines[end][0] : null;
  if (!underline) return { html: `<p>${text}</p>`, next: end };
  const tag = underline === "=" ? "h1" : "h2";
  return { html: `<${tag}>${text}</${tag}>`, next: end + 1 };
}

/** The kinds of blocks in the order they are looked for; everything else is a paragraph. */
const BLOCKS: ReadBlock[] = [readFence, readIndentedCode, readHeading, readRule, readQuote, readTable, readList];

function readBlock(lines: string[], at: number, options: MarkdownOptions): Block {
  for (const read of BLOCKS) {
    const block = read(lines, at, options);
    if (block) return block;
  }
  return readParagraph(lines, at);
}

function renderBlocks(lines: string[], options: MarkdownOptions): string {
  const out: string[] = [];
  let at = 0;
  while (at < lines.length) {
    if (lines[at].trim() === "") {
      at += 1;
      continue;
    }
    const { html, next } = readBlock(lines, at, options);
    out.push(html);
    at = next;
  }
  return out.join("\n");
}

export function renderMarkdown(markdown: string, options: MarkdownOptions = {}): string {
  return renderBlocks(markdown.replace(/\r\n?/g, "\n").split("\n"), options);
}
