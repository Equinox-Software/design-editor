// Texts of the page, where the browser put them.

import { estimateTextWidth } from "../../../../core/design/text-metrics.ts";
import type { CapturedLayer } from "../../../../shared/live-protocol.ts";
import { mixed } from "./css-values.ts";
import type { Container, Rect, Scan } from "./scan.ts";

interface Line {
  text: string;
  rect: Rect;
}

interface TextLook {
  color?: string;
  selector?: string;
  style?: CSSStyleDeclaration;
}

export const fontSizeOf = (style: CSSStyleDeclaration): number => Number.parseFloat(style.fontSize) || 16;

const alignOf = ({ textAlign }: CSSStyleDeclaration): CapturedLayer["align"] =>
  /center/.test(textAlign) ? "center" : /right|end/.test(textAlign) ? "right" : "left";

/** Adds a text at a place of the window. It looks like the element unless `look` says otherwise. */
export function addText(scan: Scan, container: Container, text: string, rect: Rect, look: TextLook = {}): void {
  const { inner, behind, scale, isShown } = container;
  const { style = container.style, color = container.style.color } = look;
  const value = text.replace(/\s+/g, " ").trim();
  const ink = scan.colorOf(color);
  if (!value || !isShown || rect.width < 1 || !ink || ink.alpha === 0) return;
  scan.count += 1;
  container.texts += 1;
  const fontSize = fontSizeOf(style) * scale;
  const lineHeight = (Number.parseFloat(style.lineHeight) || 0) * scale;
  const letterSpacing = (Number.parseFloat(style.letterSpacing) || 0) * scale;
  container.children.push({
    kind: "text",
    name: value.slice(0, 40),
    x: rect.left - inner.x,
    y: rect.top - inner.y,
    w: rect.width,
    h: rect.height,
    selector: look.selector ?? `${container.selector}::text${container.texts}`,
    text: style.textTransform === "uppercase" ? value.toUpperCase() : value,
    fontSize,
    ...(lineHeight > 0 && rect.height > fontSize * 2 ? { lineHeight: lineHeight / fontSize } : {}),
    ...(letterSpacing ? { letterSpacing } : {}),
    fontWeight: Number(style.fontWeight) || 400,
    color: mixed(ink, behind),
    align: alignOf(style),
  });
}

/** The lines the browser broke a text into. */
function linesOf(node: Node): Line[] {
  const lines: Array<{ words: string[]; left: number; top: number; right: number; bottom: number }> = [];
  const range = node.ownerDocument!.createRange();
  for (const word of (node.textContent ?? "").matchAll(/\S+/g)) {
    range.setStart(node, word.index);
    range.setEnd(node, word.index + word[0].length);
    const { left, top, right, bottom } = range.getBoundingClientRect();
    const line = lines.at(-1);
    if (line && top < (line.top + line.bottom) / 2) {
      line.words.push(word[0]);
      line.right = right;
    } else lines.push({ words: [word[0]], left, top, right, bottom });
  }
  return lines.map(({ words, left, top, right, bottom }) => ({ text: words.join(" "), rect: { left, top, width: right - left, height: bottom - top } }));
}

/** What an ellipsis leaves of a text that would go on beyond `right`. */
function shortened(node: Node, right: number, ellipsis: number): Line {
  const text = node.textContent ?? "";
  const range = node.ownerDocument!.createRange();
  range.selectNodeContents(node);
  const { left, top, height } = range.getBoundingClientRect();
  let [fits, tooLong] = [0, text.length];
  while (tooLong - fits > 1) {
    const middle = (fits + tooLong) >> 1;
    range.setEnd(node, middle);
    if (range.getBoundingClientRect().right <= right - ellipsis) fits = middle;
    else tooLong = middle;
  }
  return { text: `${text.slice(0, fits).trimEnd()}…`, rect: { left, top, width: right - left, height } };
}

/** Whether the lines of a text share their place with other texts, which one box around them would cover. */
export const isMixed = ({ element, style }: Container): boolean =>
  style.display === "inline" || [...element.childNodes].filter((node) => node.nodeType === 1 || node.textContent?.trim()).length > 1;

/** Adds a text node; `ellipsisAt` is where the element cuts its texts off. */
export function addTextNode(scan: Scan, container: Container, node: Node, ellipsisAt: number, inLines: boolean): void {
  const range = scan.win.document.createRange();
  range.selectNodeContents(node);
  const rect = range.getBoundingClientRect();
  const size = fontSizeOf(container.style) * container.scale;
  if (rect.right > ellipsisAt + 1) {
    const line = shortened(node, ellipsisAt, size);
    addText(scan, container, line.text, line.rect);
  } else if (inLines && rect.height > size * 2) for (const line of linesOf(node)) addText(scan, container, line.text, line.rect);
  else addText(scan, container, node.textContent ?? "", rect);
}

/** The text of a `content` value; null when it is a picture, a counter or nothing. */
function contentText(content: string | null | undefined): string | null {
  const raw = (content ?? "").trim();
  if (!raw || /^(?:none|normal|""|'')$/.test(raw)) return null;
  if (/^(url|attr|counter|counters|image-set|linear-gradient|radial-gradient)\(/i.test(raw)) return null;
  const isQuoted = (raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"));
  const text = (isQuoted ? raw.slice(1, -1) : raw).replace(/\\([\\"'])/g, "$1").replace(/\\A\s?/gi, "\n");
  return text.trim() ? text : null;
}

/** The place behind the last line of an element, where its `::after` goes. */
function placeAfter({ element, scale }: Container, text: string, pseudo: CSSStyleDeclaration): Rect | null {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  const last = [...range.getClientRects()].at(-1);
  if (!last) return null;
  const size = fontSizeOf(pseudo) * scale;
  return { left: last.right + (/^\s/.test(text) ? size * 0.25 : 0), top: last.top, width: estimateTextWidth(text.trim(), size), height: last.height };
}

export function addPseudo(scan: Scan, container: Container, which: "::before" | "::after"): void {
  const { element, box, style, selector } = container;
  const pseudo = scan.win.getComputedStyle(element, which);
  if (!pseudo || pseudo.display === "none" || pseudo.visibility === "hidden" || Number(pseudo.opacity) === 0) return;
  const text = contentText(pseudo.content);
  if (text === null) return;
  const isBehindText = which === "::after" && !/absolute|fixed/.test(pseudo.position) && element.childNodes.length > 0;
  const rect = (isBehindText && placeAfter(container, text, pseudo)) || box;
  addText(scan, container, text, rect, { color: pseudo.color || style.color, selector: `${selector}${which}`, style: pseudo });
}
