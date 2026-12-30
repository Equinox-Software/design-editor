// Measures the page: its visible boxes, texts and pictures, as layers.

import type { CapturedLayer, PageCapture } from "../../../../shared/live-protocol.ts";
import { selectorFor } from "../selector.ts";
import { addBorderLines, type BoxLook, boxLayer, boxLookOf } from "./box-look.ts";
import { createColorReader, mixed } from "./css-values.ts";
import { addFieldText, isField, isMark, scanMark } from "./fields.ts";
import { MAX_HEIGHT, MAX_LAYERS } from "./limits.ts";
import { addBackground, isPicture, scanPicture } from "./pictures.ts";
import { type Container, isTiny, type Origin, type Scan, type ScannedElement } from "./scan.ts";
import { addPseudo, addTextNode, isMixed } from "./texts.ts";

const SKIPPED = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "LINK", "META", "IFRAME", "OBJECT"]);
const PAPER = "#FFFFFF";

/** What an element takes from the ones around it. */
interface Surroundings {
  origin: Origin;
  /** The color behind it. */
  below: string;
  /** What can be seen of it. */
  clip: DOMRect | null;
  /** Where its texts end in an ellipsis. */
  ellipsisAt: number;
}

const isOutside = (box: DOMRect, clip: DOMRect): boolean =>
  box.right <= clip.left || box.left >= clip.right || box.bottom <= clip.top || box.top >= clip.bottom;

function nameOf(element: Element): string {
  const label = element.getAttribute("aria-label") ?? element.getAttribute("title") ?? element.id;
  if (label) return label.slice(0, 60);
  const part = [...element.classList].map((name) => name.match(/^Mui([A-Z][A-Za-z]+)-root$/)?.[1]).find(Boolean);
  return part ?? element.tagName.toLowerCase();
}

/** How much larger or smaller than its own size a transform shows an element. */
function scaleOf({ element, box }: ScannedElement): number {
  const { offsetWidth, offsetHeight } = element as HTMLElement;
  if (!offsetWidth || !offsetHeight) return 1;
  const [scale, other] = [box.width / offsetWidth, box.height / offsetHeight];
  return Math.abs(scale - other) < 0.05 && Math.abs(scale - 1) > 0.05 ? scale : 1;
}

/** Measures an element; null when nothing of it can be seen. */
function scanElement(scan: Scan, element: Element, clip: DOMRect | null): ScannedElement | null {
  const style = scan.win.getComputedStyle(element);
  if (style.display === "none") return null;
  const box = element.getBoundingClientRect();
  if (clip && box.width > 0 && isOutside(box, clip)) return null;
  const opacity = Number(style.opacity);
  if (opacity === 0) return null;
  return {
    element,
    tag: element.tagName.toUpperCase(),
    style,
    box,
    isShown: style.visibility !== "hidden" && opacity > 0,
    name: nameOf(element),
    selector: selectorFor(element),
  };
}

function addContents(scan: Scan, container: Container, look: BoxLook, around: Surroundings): void {
  const { element, style, box, inner, behind, scale, children } = container;
  const clips = /hidden|auto|scroll|clip/.test(`${style.overflowX}${style.overflowY}`);
  const hasEllipsis = style.textOverflow === "ellipsis" && clips && element.scrollWidth > element.clientWidth;
  const ellipsisAt = hasEllipsis ? box.right - ((Number.parseFloat(style.paddingRight) || 0) + look.sides.right.width) * scale : around.ellipsisAt;
  const inLines = isMixed(container);
  for (const node of element.childNodes) {
    if (node.nodeType === 3 && node.textContent?.trim()) addTextNode(scan, container, node, ellipsisAt, inLines);
    else if (node.nodeType === 1) children.push(...visit(scan, node as Element, { origin: inner, below: behind, clip: clips ? box : around.clip, ellipsisAt }));
  }
}

function scanBox(scan: Scan, scanned: ScannedElement, around: Surroundings): CapturedLayer[] {
  const { box } = scanned;
  const look = boxLookOf(scanned, scan, around.below);
  const container: Container = {
    ...scanned,
    inner: look.isBox ? { x: box.left, y: box.top } : around.origin,
    behind: look.fill ?? around.below,
    scale: scaleOf(scanned),
    children: [],
    texts: 0,
  };
  addBackground(scan, container);
  addPseudo(scan, container, "::before");
  if (isMark(scanned)) return scanMark(scanned, around.origin);
  if (isField(scanned)) addFieldText(scan, container, look);
  else addContents(scan, container, look, around);
  addPseudo(scan, container, "::after");
  addBorderLines(scan, container, look);
  if (!look.isBox || isTiny(box)) return container.children;
  scan.count += 1;
  return [boxLayer(container, around.origin, look)];
}

function visit(scan: Scan, element: Element, around: Surroundings): CapturedLayer[] {
  if (SKIPPED.has(element.tagName.toUpperCase()) || scan.ignore(element)) return [];
  if (scan.count >= MAX_LAYERS) {
    scan.isCut = true;
    return [];
  }
  const scanned = scanElement(scan, element, around.clip);
  if (!scanned) return [];
  return isPicture(scanned) ? scanPicture(scan, scanned, around.origin) : scanBox(scan, scanned, around);
}

function backgroundOf({ win, colorOf }: Scan): string {
  const { body, documentElement } = win.document;
  const color = [body, documentElement].map((element) => colorOf(win.getComputedStyle(element).backgroundColor)).find((found) => found && found.alpha > 0);
  return color ? mixed(color, PAPER) : PAPER;
}

/** The visible page as measured boxes, texts and pictures. */
export function capturePage(win: Window, ignore: (element: Element) => boolean = () => false): PageCapture {
  const doc = win.document;
  const root = doc.documentElement;
  const width = root.clientWidth;
  const height = Math.min(MAX_HEIGHT, Math.max(root.scrollHeight, root.clientHeight));
  const scan: Scan = { win, colorOf: createColorReader(doc), ignore, count: 0, isCut: false };
  const background = backgroundOf(scan);
  const { left, top } = root.getBoundingClientRect();
  const page: Surroundings = { origin: { x: left, y: top }, below: background, clip: null, ellipsisAt: Infinity };
  const layers = [...doc.body.children].flatMap((element) => visit(scan, element, page));
  const url = typeof win.location?.href === "string" ? win.location.href : undefined;
  return { title: doc.title, ...(url ? { url } : {}), width, scrollX: win.scrollX, scrollY: win.scrollY, height, background, layers, isCut: scan.isCut };
}
