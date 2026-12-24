// Turns the page shown in the Live tab into layers. `capturePage` runs inside
// the page and only measures; `screenFromCapture` runs in the editor, where a
// capture of another origin is untrusted data and is checked value by value.

import type { DesignDoc, DesignNode } from "./model.ts";
import { createNode, IMAGE_URL } from "./model.ts";

export interface CapturedLayer {
  kind: "box" | "text" | "image";
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  radius?: number;
  border?: { color: string; width: number };
  opacity?: number;
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  color?: string;
  align?: "left" | "center" | "right";
  /** Data URL of a picture. */
  url?: string;
  /** Address of a picture the page itself was not allowed to read. */
  source?: string;
  children?: CapturedLayer[];
}

export interface PageCapture {
  title: string;
  width: number;
  height: number;
  background: string;
  layers: CapturedLayer[];
  /** The page had more layers than a capture takes. */
  isCut: boolean;
}

const MAX_LAYERS = 4000;
const MAX_HEIGHT = 12_000;
const MAX_PICTURE = 400_000;
const SKIPPED = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "LINK", "META", "IFRAME", "OBJECT"]);

// ------------------------------------------------------------ in the page

/** "#rrggbb" and how opaque a computed color is. */
export function readColor(value: string): { hex: string; alpha: number } | null {
  const parts = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+)(%?))?\s*\)$/);
  if (!parts) return /^#[0-9a-f]{6}$/i.test(value) ? { hex: value.toUpperCase(), alpha: 1 } : null;
  const hex = `#${parts.slice(1, 4).map((part) => Math.min(255, Math.round(Number(part))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  return { hex, alpha: parts[4] === undefined ? 1 : Number(parts[4]) / (parts[5] ? 100 : 1) };
}

/** The color a see-through one has in front of another. */
function mixed(top: { hex: string; alpha: number }, below: string): string {
  if (top.alpha >= 1) return top.hex;
  const channels = [1, 3, 5].map((at) => {
    const value = Number.parseInt(top.hex.slice(at, at + 2), 16) * top.alpha + Number.parseInt(below.slice(at, at + 2), 16) * (1 - top.alpha);
    return Math.round(value).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`.toUpperCase();
}

function nameOf(element: Element): string {
  const label = element.getAttribute("aria-label") ?? element.getAttribute("title") ?? element.id;
  if (label) return label.slice(0, 60);
  const part = [...element.classList].map((name) => name.match(/^Mui([A-Z][A-Za-z]+)-root$/)?.[1]).find(Boolean);
  return part ?? element.tagName.toLowerCase();
}

function pictureOf(element: Element, win: Window): string | undefined {
  const tag = element.tagName.toUpperCase();
  try {
    if (tag === "SVG") {
      const copy = element.cloneNode(true) as Element;
      const { width, height } = element.getBoundingClientRect();
      const { color, fill } = win.getComputedStyle(element);
      copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      copy.setAttribute("width", String(width));
      copy.setAttribute("height", String(height));
      copy.setAttribute("style", `color:${color};fill:${fill}`);
      const bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(copy));
      return `data:image/svg+xml;base64,${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))}`;
    }
    const size = tag === "IMG" ? { w: (element as HTMLImageElement).naturalWidth, h: (element as HTMLImageElement).naturalHeight } : { w: (element as HTMLCanvasElement).width, h: (element as HTMLCanvasElement).height };
    const box = element.getBoundingClientRect();
    const scale = Math.min(1, (box.width * 2) / size.w);
    const canvas = win.document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(size.w * scale));
    canvas.height = Math.max(1, Math.round(size.h * scale));
    canvas.getContext("2d")!.drawImage(element as HTMLImageElement, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    // A picture of another origin cannot be read; its box stays.
    return undefined;
  }
}

/** The visible page as measured boxes, texts and pictures. */
export function capturePage(win: Window, ignore: (element: Element) => boolean = () => false): PageCapture {
  const doc = win.document;
  const root = doc.documentElement;
  const width = root.clientWidth;
  const height = Math.min(MAX_HEIGHT, Math.max(root.scrollHeight, root.clientHeight));
  let count = 0;
  let isCut = false;

  const place = (box: DOMRect, origin: { x: number; y: number }): Pick<CapturedLayer, "x" | "y" | "w" | "h"> => ({ x: box.left - origin.x, y: box.top - origin.y, w: box.width, h: box.height });

  const visit = (element: Element, origin: { x: number; y: number }, below: string, clip: DOMRect | null): CapturedLayer[] => {
    if (SKIPPED.has(element.tagName.toUpperCase()) || ignore(element)) return [];
    if (count >= MAX_LAYERS) {
      isCut = true;
      return [];
    }
    const style = win.getComputedStyle(element);
    if (style.display === "none") return [];
    const box = element.getBoundingClientRect();
    if (clip && (box.right <= clip.left || box.left >= clip.right || box.bottom <= clip.top || box.top >= clip.bottom) && box.width > 0) return [];
    const isShown = style.visibility !== "hidden" && Number(style.opacity) > 0;
    if (Number(style.opacity) === 0) return [];
    const base = { ...place(box, origin), name: nameOf(element) };
    const tag = element.tagName.toUpperCase();

    if (tag === "SVG" || tag === "IMG" || tag === "CANVAS") {
      if (!isShown || box.width < 1 || box.height < 1) return [];
      count += 1;
      const url = pictureOf(element, win);
      return [{ ...base, kind: "image", name: tag === "SVG" ? "Icon" : (element.getAttribute("alt") || "Picture"), ...(url ? { url } : { fill: "#E3E6EC", ...(tag === "IMG" ? { source: (element as HTMLImageElement).currentSrc || (element as HTMLImageElement).src } : {}) }) }];
    }

    const back = readColor(style.backgroundColor);
    const fill = back && back.alpha > 0 && isShown ? mixed(back, below) : undefined;
    const sides = (["Top", "Right", "Bottom", "Left"] as const).map((side) => ({
      side,
      width: style[`border${side}Style`] === "none" ? 0 : Number.parseFloat(style[`border${side}Width`]) || 0,
      color: readColor(style[`border${side}Color`]),
    }));
    const drawn = isShown ? sides.filter((side) => side.width > 0 && side.color && side.color.alpha > 0) : [];
    const isFramed = drawn.length === 4;
    const clips = /hidden|auto|scroll|clip/.test(`${style.overflowX}${style.overflowY}`);
    const isBox = fill !== undefined || isFramed || Number(style.opacity) < 1;
    const inner = isBox ? { x: box.left, y: box.top } : origin;
    const behind = fill ?? below;
    const children: CapturedLayer[] = [];

    const addText = (text: string, rect: { left: number; top: number; width: number; height: number }, color = style.color): void => {
      const value = text.replace(/\s+/g, " ").trim();
      const ink = readColor(color);
      if (!value || !isShown || rect.width < 1 || !ink || ink.alpha === 0) return;
      count += 1;
      const transformed = style.textTransform === "uppercase" ? value.toUpperCase() : value;
      const align = /center/.test(style.textAlign) ? "center" : /right|end/.test(style.textAlign) ? "right" : "left";
      children.push({
        kind: "text", name: value.slice(0, 40), x: rect.left - inner.x, y: rect.top - inner.y, w: rect.width, h: rect.height,
        text: transformed, fontSize: Number.parseFloat(style.fontSize) || 16, fontWeight: Number(style.fontWeight) || 400, color: mixed(ink, behind), align,
      });
    };

    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      const field = element as HTMLInputElement;
      if (tag === "INPUT" && /^(checkbox|radio)$/.test(field.type)) {
        if (!isShown || Number(style.opacity) === 0) return [];
        return [{ ...base, kind: "box", fill: field.checked ? "#1976D2" : "#FFFFFF", border: { color: "#767676", width: 1 }, radius: field.type === "radio" ? box.width / 2 : 2 }];
      }
      const text = tag === "SELECT" ? ((element as HTMLSelectElement).selectedOptions[0]?.text ?? "") : field.type === "password" ? "•".repeat(field.value.length) : field.value;
      const left = box.left + Number.parseFloat(style.paddingLeft || "0") + sides[3].width;
      const size = (Number.parseFloat(style.fontSize) || 16) * 1.3;
      const top = tag === "TEXTAREA" ? box.top + Number.parseFloat(style.paddingTop || "0") : box.top + (box.height - size) / 2;
      addText(text || field.placeholder || "", { left, top, width: Math.max(1, box.right - left - 4), height: size }, text ? style.color : "rgb(117, 117, 117)");
    } else {
      for (const node of element.childNodes) {
        if (node.nodeType === 3 && node.textContent?.trim()) {
          const range = doc.createRange();
          range.selectNodeContents(node);
          addText(node.textContent, range.getBoundingClientRect());
        } else if (node.nodeType === 1) {
          children.push(...visit(node as Element, inner, behind, clips ? box : clip));
        }
      }
    }
    if (!isFramed) {
      for (const { side, width: thickness, color } of drawn) {
        count += 1;
        const isRow = side === "Top" || side === "Bottom";
        const at = { x: side === "Right" ? box.right - thickness : box.left, y: side === "Bottom" ? box.bottom - thickness : box.top };
        children.push({ kind: "box", name: "Line", x: at.x - inner.x, y: at.y - inner.y, w: isRow ? box.width : thickness, h: isRow ? thickness : box.height, fill: mixed(color!, behind) });
      }
    }
    if (!isBox || box.width < 1 || box.height < 1) return children;
    count += 1;
    const layer: CapturedLayer = { ...base, kind: "box", children };
    if (fill) layer.fill = fill;
    if (isFramed) layer.border = { color: mixed(drawn[0].color!, behind), width: drawn[0].width };
    const radius = Number.parseFloat(style.borderTopLeftRadius) || 0;
    if (radius > 0) layer.radius = Math.min(radius, box.width / 2, box.height / 2);
    if (Number(style.opacity) < 1) layer.opacity = Number(style.opacity);
    return [layer];
  };

  const page = [doc.body, root].map((element) => readColor(win.getComputedStyle(element).backgroundColor)).find((color) => color && color.alpha > 0);
  const background = page ? mixed(page, "#FFFFFF") : "#FFFFFF";
  const top = root.getBoundingClientRect();
  const layers = [...doc.body.children].flatMap((element) => visit(element, { x: top.left, y: top.top }, background, null));
  return { title: doc.title, width, height, background, layers, isCut };
}

// ------------------------------------------------------------ in the editor

/** Loads the pictures the page could not read itself. `load` answers a data URL, or null to keep the empty box. */
export async function loadPictures(page: unknown, load: (address: string) => Promise<string | null>): Promise<void> {
  const known = new Map<string, Promise<string | null>>();
  const jobs: Promise<void>[] = [];
  const visit = (layers: unknown): void => {
    if (!Array.isArray(layers)) return;
    for (const layer of layers as Array<Partial<CapturedLayer> | null>) {
      if (!layer || typeof layer !== "object") continue;
      visit(layer.children);
      const { source } = layer;
      if (layer.kind !== "image" || layer.url || typeof source !== "string") continue;
      if (!known.has(source)) known.set(source, load(source).catch(() => null));
      jobs.push(
        known.get(source)!.then((url) => {
          if (!url || url.length > MAX_PICTURE || !IMAGE_URL.test(url)) return;
          layer.url = url;
          delete layer.fill;
        }),
      );
    }
  };
  visit((page as Partial<PageCapture> | null)?.layers);
  await Promise.all(jobs);
}

const number = (value: unknown, min: number, max: number, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
const string = (value: unknown, fallback: string, max = 5000): string => (typeof value === "string" ? value.slice(0, max) : fallback);
const hex = (value: unknown, fallback: string): string => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

export interface CapturedScreen {
  screen: DesignNode;
  /** Pictures its layers use, by name. */
  images: Record<string, string>;
}

/** Builds a screen from a capture; `null` when the message is not one. */
export function screenFromCapture(data: unknown, doc: DesignDoc): CapturedScreen | null {
  const capture = data as Partial<PageCapture> | null;
  if (!capture || typeof capture !== "object" || !Array.isArray(capture.layers)) return null;
  const images: Record<string, string> = {};
  const names = new Map<string, string>();
  let count = 0;

  const imageName = (url: string): string => {
    let name = names.get(url);
    for (let index = names.size + 1; !name || (images[name] ?? doc.images?.[name] ?? url) !== url; index += 1) name = `capture-${index}`;
    names.set(url, name);
    images[name] = url;
    return name;
  };

  const build = (raw: unknown): DesignNode[] => {
    const layer = raw as Partial<CapturedLayer> | null;
    if (!layer || typeof layer !== "object" || (count += 1) > MAX_LAYERS * 2) return [];
    const box = { x: Math.round(number(layer.x, -20000, 20000)), y: Math.round(number(layer.y, -20000, 20000)), w: Math.max(1, Math.round(number(layer.w, 0, 20000))), h: Math.max(1, Math.round(number(layer.h, 0, 20000))) };
    const base = { ...box, name: string(layer.name, "Layer", 60) || "Layer", opacity: number(layer.opacity, 0, 1, 1) };
    if (layer.kind === "text") {
      const fontSize = Math.round(number(layer.fontSize, 1, 400, 16));
      // Fonts differ a little between the page and the canvas; a line must not wrap because of it.
      const isLine = box.h < fontSize * 2;
      const align = layer.align === "center" || layer.align === "right" ? layer.align : "left";
      const extra = isLine ? Math.ceil(box.w * 0.08) + 2 : 0;
      const x = box.x - (align === "center" ? Math.floor(extra / 2) : align === "right" ? extra : 0);
      return [createNode("text", { ...base, x, w: box.w + extra, text: string(layer.text, ""), fontSize, fontWeight: number(layer.fontWeight, 100, 900, 400), textColor: hex(layer.color, "#1A1C22"), align })];
    }
    const children = Array.isArray(layer.children) ? layer.children.flatMap(build) : [];
    const border = layer.border && typeof layer.border === "object" ? { color: hex(layer.border.color, "#C4C4C4"), width: Math.max(1, Math.round(number(layer.border.width, 0, 100, 1))) } : null;
    const look = { ...base, fill: hex(layer.fill, "none"), radius: Math.round(number(layer.radius, 0, 2000)), border };
    const url = layer.kind === "image" && typeof layer.url === "string" && layer.url.length <= MAX_PICTURE && IMAGE_URL.test(layer.url) ? layer.url : null;
    if (url) return [createNode("rect", { ...look, image: imageName(url) })];
    return [createNode(children.length > 0 ? "frame" : "rect", { ...look, children })];
  };

  const screen = createNode("frame", {
    name: string(capture.title, "", 60).trim() || "Captured page",
    w: Math.round(number(capture.width, 100, 10000, 1280)),
    h: Math.round(number(capture.height, 100, MAX_HEIGHT, 800)),
    fill: hex(capture.background, "#FFFFFF"),
    radius: 0,
    children: capture.layers.flatMap(build),
  });
  return { screen, images };
}
