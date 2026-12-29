// A small, dependency-free Markdown renderer for the Docs tab and comments.
// It covers the CommonMark core - headings (ATX and setext), paragraphs with
// hard breaks, fenced and indented code, blockquotes, nested lists with task
// items, tables with alignment, rules, links, images, autolinks and the usual
// inline emphasis - and escapes every piece of text, so a document can never
// inject markup. Raw HTML is shown as text on purpose.
//
// Mermaid blocks are handed to an optional renderer; without one they stay a
// normal code block.

import { highlightHtml, languageNamed } from "./highlight.ts";

export interface MarkdownOptions {
  /** Renders a ```mermaid block. Return null to show the source instead. */
  mermaid?: (source: string) => string | null;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Only links and images to real pages: http(s), mailto, absolute or relative
// paths, anchors. Any other absolute scheme (javascript:, data:, ...) is dropped.
const SAFE_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const SAFE_URL = /^(https?:\/\/|mailto:|\/|#|\.{0,2}\/)/i;

function safeUrl(url: string): boolean {
  return SAFE_URL.test(url) || !SAFE_SCHEME.test(url);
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

// ------------------------------------------------------------ inline

function renderInline(text: string): string {
  // Code spans and autolinks are protected first: their content is never
  // emphasis or a link, and they are already escaped when restored.
  const kept: string[] = [];
  const keep = (html: string): string => {
    kept.push(html);
    return `\u0000${kept.length - 1}\u0000`;
  };

  let source = text.replace(/(`+)([\s\S]*?)\1/g, (_match, _ticks: string, code: string) => {
    const value = code.length > 2 && code.startsWith(" ") && code.endsWith(" ") ? code.slice(1, -1) : code;
    return keep(`<code>${escapeHtml(value)}</code>`);
  });

  source = source.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, (_match, url: string) =>
    keep(`<a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(url)}</a>`)
  );

  // Backslash escapes keep the next character literal through the emphasis pass.
  source = source.replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, (_match, char: string) => keep(escapeHtml(char)));

  let html = escapeHtml(source);

  // Images before links, both only for safe URLs; unsafe ones degrade to their text.
  html = html.replace(/!\[([^\]]*)\]\(([^()\s]+)\)/g, (match, alt: string, url: string) =>
    safeUrl(url) ? keep(`<img src="${url}" alt="${alt}" loading="lazy" />`) : match
  );
  html = html.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (match, label: string, url: string) =>
    safeUrl(url) ? `<a href="${url}" target="_blank" rel="noreferrer">${label}</a>` : label
  );

  html = html.replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  html = html.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^_\w])_([^_\n]+)_(?![\w])/g, "$1<em>$2</em>");
  html = html.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");

  return html.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => kept[Number(index)]);
}

/** Inline-renders a run of lines, keeping hard breaks (two spaces or a trailing backslash). */
function renderLines(lines: string[]): string {
  // One inline pass over the joined text, so emphasis and links may span a
  // soft line break; hard breaks become a marker first and HTML afterwards.
  const HARD_BREAK = "\u0001";
  const parts: string[] = [];
  lines.forEach((line, index) => {
    const hard = /(?: {2,}|\\)$/.test(line);
    parts.push(hard ? line.replace(/(?: {2,}|\\)$/, "") : line);
    if (index < lines.length - 1) parts.push(hard ? HARD_BREAK : " ");
  });
  return renderInline(parts.join("")).replaceAll(HARD_BREAK, "<br />\n");
}

// ------------------------------------------------------------ blocks

function languageOf(info: string): string {
  return info.trim().split(/\s+/)[0].replace(/[^\w-]/g, "");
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
  return (
    lines[index].includes("|") &&
    index + 1 < lines.length &&
    TABLE_SEPARATOR.test(lines[index + 1]) &&
    lines[index + 1].includes("-")
  );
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

function renderList(lines: string[], start: number, options: MarkdownOptions): { html: string; next: number } {
  const first = matchList(lines[start])!;
  const base = first.indent;
  const items: string[][] = [];
  let index = start;

  while (index < lines.length) {
    const line = lines[index];
    const item = matchList(line);
    if (item && item.indent === base) {
      items.push([item.content]);
      index++;
      continue;
    }
    if (item && item.indent > base) {
      // A nested item belongs to the current item, dedented to its own level.
      items[items.length - 1].push(line.slice(base + 2));
      index++;
      continue;
    }
    if (line.trim() === "") {
      let next = index + 1;
      while (next < lines.length && lines[next].trim() === "") next++;
      const following = next < lines.length ? matchList(lines[next]) : null;
      if (following && following.indent >= base) {
        items[items.length - 1].push("");
        index++;
        continue;
      }
      break;
    }
    if (/^\s+/.test(line)) {
      const spaces = line.match(/^\s*/)![0].length;
      items[items.length - 1].push(line.slice(Math.min(base + 2, spaces)));
      index++;
      continue;
    }
    break;
  }

  const rendered = items.map((itemLines) => {
    let task = "";
    const taskMatch = itemLines[0]?.match(/^\[([ xX])\]\s+(.*)$/);
    if (taskMatch) {
      task = `<input type="checkbox" disabled${taskMatch[1] === " " ? "" : " checked"} /> `;
      itemLines = [taskMatch[2], ...itemLines.slice(1)];
    }
    return `<li>${task}${unwrapParagraph(renderBlocks(itemLines, options))}</li>`;
  });

  const tag = first.ordered ? "ol" : "ul";
  const startNumber = first.ordered ? Number.parseInt(first.marker, 10) : 1;
  const startAttr = startNumber !== 1 ? ` start="${startNumber}"` : "";
  return { html: `<${tag}${startAttr}>${rendered.join("")}</${tag}>`, next: index };
}

function renderBlocks(lines: string[], options: MarkdownOptions): string {
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i++;
      continue;
    }

    const fence = line.match(FENCE);
    if (fence) {
      const marker = fence[1];
      const language = languageOf(fence[2]);
      const code: string[] = [];
      i++;
      const close = new RegExp(`^${marker[0]}{${marker.length},}\\s*$`);
      while (i < lines.length && !close.test(lines[i])) code.push(lines[i++]);
      i++; // closing fence
      const source = code.join("\n");
      if (language === "mermaid" && options.mermaid) {
        const diagram = options.mermaid(source);
        if (diagram) {
          out.push(`<div class="mermaid-block">${diagram}</div>`);
          continue;
        }
      }
      out.push(codeBlock(source, language));
      continue;
    }

    // Indented code block: four spaces at the start of a block.
    if (/^ {4,}\S/.test(line)) {
      const code: string[] = [];
      while (i < lines.length && (lines[i].trim() === "" || /^ {4,}/.test(lines[i]))) {
        code.push(lines[i].replace(/^ {4}/, ""));
        i++;
      }
      while (code.length > 0 && code[code.length - 1].trim() === "") code.pop();
      out.push(codeBlock(code.join("\n"), ""));
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].replace(/\s+#+\s*$/, "").trim();
      out.push(`<h${level}>${renderInline(text)}</h${level}>`);
      i++;
      continue;
    }

    if (RULE.test(line)) {
      out.push("<hr />");
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) quote.push(lines[i++].replace(QUOTE, ""));
      out.push(`<blockquote>${renderBlocks(quote, options)}</blockquote>`);
      continue;
    }

    if (isTableStart(lines, i)) {
      const header = cells(line);
      const aligns = cells(lines[i + 1]).map(cellAlign);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") rows.push(cells(lines[i++]));
      const cell = (tag: string, text: string, column: number): string => {
        const align = aligns[column];
        return `<${tag}${align ? ` class="align-${align}"` : ""}>${renderInline(text)}</${tag}>`;
      };
      const head = header.map((text, column) => cell("th", text, column)).join("");
      const body = rows
        .map((row) => `<tr>${row.map((text, column) => cell("td", text, column)).join("")}</tr>`)
        .join("");
      out.push(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
      continue;
    }

    if (matchList(line)) {
      const list = renderList(lines, i, options);
      out.push(list.html);
      i = list.next;
      continue;
    }

    // Paragraph, possibly ending in a setext heading underline.
    const paragraph: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !isBlockStart(lines, i) &&
      !/^=+\s*$/.test(lines[i]) &&
      !/^-+\s*$/.test(lines[i])
    ) {
      paragraph.push(lines[i++]);
    }
    if (i < lines.length && /^=+\s*$/.test(lines[i])) {
      i++;
      out.push(`<h1>${renderLines(paragraph)}</h1>`);
      continue;
    }
    if (i < lines.length && /^-+\s*$/.test(lines[i])) {
      i++;
      out.push(`<h2>${renderLines(paragraph)}</h2>`);
      continue;
    }
    out.push(`<p>${renderLines(paragraph)}</p>`);
  }

  return out.join("\n");
}

export function renderMarkdown(markdown: string, options: MarkdownOptions = {}): string {
  return renderBlocks(markdown.replace(/\r\n?/g, "\n").split("\n"), options);
}
