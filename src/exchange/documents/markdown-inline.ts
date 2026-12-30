// Emphasis, code, links and images within a line of Markdown.

import { escapeHtml } from "../../shared/text.ts";

// Only links and images to real pages: http(s), mailto, absolute or relative
// paths, anchors. Any other absolute scheme (javascript:, data:, ...) is dropped.
const SAFE_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const SAFE_URL = /^(https?:\/\/|mailto:|\/|#|\.{0,2}\/)/i;

function safeUrl(url: string): boolean {
  return SAFE_URL.test(url) || !SAFE_SCHEME.test(url);
}

export function renderInline(text: string): string {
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
    keep(`<a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(url)}</a>`),
  );

  // Backslash escapes keep the next character literal through the emphasis pass.
  source = source.replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, (_match, char: string) => keep(escapeHtml(char)));

  let html = escapeHtml(source);

  // Images before links, both only for safe URLs; unsafe ones degrade to their text.
  html = html.replace(/!\[([^\]]*)\]\(([^()\s]+)\)/g, (match, alt: string, url: string) =>
    safeUrl(url) ? keep(`<img src="${url}" alt="${alt}" loading="lazy" />`) : match,
  );
  html = html.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (match, label: string, url: string) =>
    safeUrl(url) ? `<a href="${url}" target="_blank" rel="noreferrer">${label}</a>` : label,
  );

  html = html.replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  html = html.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^_\w])_([^_\n]+)_(?![\w])/g, "$1<em>$2</em>");
  html = html.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");

  // eslint-disable-next-line no-control-regex -- NUL marks the places of kept snippets.
  return html.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => kept[Number(index)]);
}

/** Inline-renders a run of lines, keeping hard breaks (two spaces or a trailing backslash). */
export function renderLines(lines: string[]): string {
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
