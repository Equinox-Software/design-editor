// Pictures, icons and drawings of the page.

import type { CapturedLayer } from "../../../../shared/live-protocol.ts";
import { type Container, isTiny, type Origin, placeIn, type Scan, type ScannedElement } from "./scan.ts";

const SVG = "http://www.w3.org/2000/svg";
/** Shown where a picture cannot be read. */
const EMPTY_FILL = "#E3E6EC";
const PICTURES = new Set(["SVG", "IMG", "CANVAS"]);

export const isPicture = ({ tag }: ScannedElement): boolean => PICTURES.has(tag);

const base64 = (text: string): string => btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));

/** Copies the shapes that an SVG uses from elsewhere in the page into it. */
function addUsedShapes(copy: Element, original: Element, doc: Document): void {
  for (const use of original.querySelectorAll("use")) {
    const id = (use.getAttribute("href") ?? use.getAttribute("xlink:href") ?? "").replace(/^#/, "");
    if (!id) continue;
    const selector = `#${CSS.escape(id)}`;
    const shape = original.querySelector(selector) ? null : doc.getElementById(id);
    if (shape && !copy.querySelector(selector)) copy.appendChild(doc.createElementNS(SVG, "defs")).append(shape.cloneNode(true));
  }
}

function svgUrl({ element, style, box }: ScannedElement, doc: Document): string {
  const copy = element.cloneNode(true) as Element;
  copy.setAttribute("xmlns", SVG);
  copy.setAttribute("width", String(box.width));
  copy.setAttribute("height", String(box.height));
  copy.setAttribute("style", `color:${style.color};fill:${style.fill}`);
  addUsedShapes(copy, element, doc);
  return `data:image/svg+xml;base64,${base64(new XMLSerializer().serializeToString(copy))}`;
}

/** At most twice as large as the picture is shown. */
function bitmapUrl({ element, tag, box }: ScannedElement, doc: Document): string {
  const { naturalWidth, naturalHeight } = element as HTMLImageElement;
  const { width, height } = element as HTMLCanvasElement;
  const size = tag === "IMG" ? { w: naturalWidth, h: naturalHeight } : { w: width, h: height };
  const scale = Math.min(1, (box.width * 2) / size.w);
  const canvas = doc.createElement("canvas");
  canvas.width = Math.max(1, Math.round(size.w * scale));
  canvas.height = Math.max(1, Math.round(size.h * scale));
  canvas.getContext("2d")!.drawImage(element as HTMLImageElement, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

function pictureUrl(scanned: ScannedElement, doc: Document): string | undefined {
  try {
    return scanned.tag === "SVG" ? svgUrl(scanned, doc) : bitmapUrl(scanned, doc);
  } catch {
    // A picture of another origin cannot be read; its box stays.
    return undefined;
  }
}

/** The address of a picture the page may not read, for the editor to try. */
function sourceOf({ element, tag }: ScannedElement): Pick<CapturedLayer, "source"> {
  const { currentSrc, src } = element as HTMLImageElement;
  return tag === "IMG" ? { source: currentSrc || src } : {};
}

export function scanPicture(scan: Scan, scanned: ScannedElement, origin: Origin): CapturedLayer[] {
  const { element, tag, box, selector, isShown } = scanned;
  if (!isShown || isTiny(box)) return [];
  scan.count += 1;
  const url = pictureUrl(scanned, scan.win.document);
  const name = tag === "SVG" ? "Icon" : element.getAttribute("alt") || "Picture";
  return [{ ...placeIn(box, origin), kind: "image", name, selector, ...(url ? { url } : { fill: EMPTY_FILL, ...sourceOf(scanned) }) }];
}

/** The picture behind an element that shows it once, as an icon or a logo does. */
function backgroundOf(style: CSSStyleDeclaration): Pick<CapturedLayer, "url" | "source"> | null {
  const address = /^url\("(.*)"\)$/.exec(style.backgroundImage)?.[1].replace(/\\(.)/g, "$1");
  if (!address || !(style.backgroundRepeat === "no-repeat" || /cover|contain/.test(style.backgroundSize))) return null;
  if (!address.startsWith("data:")) return { source: address };
  const svg = /^data:image\/svg\+xml(?:;(?!base64)[^,]*)?,(.*)$/s.exec(address)?.[1];
  try {
    return { url: svg === undefined ? address : `data:image/svg+xml;base64,${base64(decodeURIComponent(svg))}` };
  } catch {
    return null;
  }
}

export function addBackground(scan: Scan, { style, box, inner, name, selector, isShown, children }: Container): void {
  const picture = isShown && !isTiny(box) ? backgroundOf(style) : null;
  if (!picture) return;
  scan.count += 1;
  children.push({ ...placeIn(box, inner), kind: "image", name, selector: `${selector}::background`, ...picture });
}
