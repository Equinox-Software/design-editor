// Turns the page shown in the Live tab into layers. `capturePage` runs inside
// the page and only measures; `screenFromCapture` runs in the editor, where a
// capture of another origin is untrusted data and is checked value by value.

import { type BoxShadow, type DesignDoc, type DesignNode, createNode } from "../../core/design/model.ts";
import { IMAGE_URL } from "../../core/design/image-embed.ts";
import { walkNodes } from "../../core/design/tree.ts";
import type { CapturedLayer, PageCapture } from "../../shared/live-protocol.ts";
import { estimateTextWidth } from "../../core/design/text-metrics.ts";
import { placeBeside } from "../../core/editing/take-changes.ts";

const MAX_LAYERS = 4000;
const MAX_HEIGHT = 12_000;
const MAX_PICTURE = 400_000;
const SKIPPED = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "LINK", "META", "IFRAME", "OBJECT"]);

function cssIdent(value: string): string {
  return value.replace(/[^\w-]/g, (char) => `\\${char}`);
}

/** A short, stable CSS selector for an element - the nearest id wins, else the child path. */
export function selectorFor(element: Element): string {
  const parts: string[] = [];
  let current: Element | null = element;
  while (current && current.nodeType === 1) {
    const tag = current.tagName.toLowerCase();
    if (tag === "html") break;
    if (current.id) {
      parts.unshift(`#${cssIdent(current.id)}`);
      break;
    }
    const classes = [...current.classList]
      .filter((name) => /^[A-Za-z_][\w-]*$/.test(name))
      .slice(0, 2)
      .map((name) => `.${name}`)
      .join("");
    let part = `${tag}${classes}`;
    const parent: Element | null = current.parentElement;
    if (parent) {
      const sameTag = [...parent.children].filter((child) => child.tagName === current!.tagName);
      if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(current) + 1})`;
    }
    parts.unshift(part);
    if (tag === "body") break;
    current = parent;
  }
  return parts.join(" > ");
}

function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth = Math.max(0, depth - 1);
    else if (char === "," && depth === 0) {
      parts.push(value.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}

/** Parses the first outer CSS box-shadow into the design model shape. */
export function parseShadow(value: string): BoxShadow | null {
  if (!value || value === "none") return null;
  const first = splitTopLevel(value)[0]?.trim();
  if (!first || first.includes("inset")) return null;
  const colorMatch = first.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/i);
  if (!colorMatch) return null;
  const color = readColor(colorMatch[0]);
  if (!color) return null;
  const rest = first.replace(colorMatch[0], " ");
  const numbers = [...rest.matchAll(/-?[\d.]+(?:px)?/g)].map((match) => Number.parseFloat(match[0])).filter(Number.isFinite);
  if (numbers.length < 2) return null;
  const [x, y, blur = 0, spread = 0] = numbers;
  const colorHex =
    color.alpha < 1
      ? `${color.hex}${Math.round(Math.max(0, Math.min(1, color.alpha)) * 255)
          .toString(16)
          .padStart(2, "0")
          .toUpperCase()}`
      : color.hex;
  return { x, y, blur, spread, color: colorHex };
}

// ------------------------------------------------------------ in the page

/** "#rrggbb" and how opaque a computed color is. */
export function readColor(value: string): { hex: string; alpha: number } | null {
  const parts = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+)(%?))?\s*\)$/);
  if (!parts) return /^#[0-9a-f]{6}$/i.test(value) ? { hex: value.toUpperCase(), alpha: 1 } : null;
  const hex = `#${parts
    .slice(1, 4)
    .map((part) =>
      Math.min(255, Math.round(Number(part)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();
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

/** Reads the colors only a browser can, such as `oklch()` and `color-mix()`. */
function colorReader(doc: Document): (value: string) => ReturnType<typeof readColor> {
  const known = new Map<string, ReturnType<typeof readColor>>();
  let paper: CanvasRenderingContext2D | null | undefined;
  const paint = (value: string): ReturnType<typeof readColor> => {
    if (!/^(?:color|okl(?:ch|ab)|l(?:ch|ab)|hsla?)\(/.test(value)) return null;
    paper ??= Object.assign(doc.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    if (!paper) return null;
    paper.clearRect(0, 0, 1, 1);
    paper.fillStyle = value;
    paper.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = paper.getImageData(0, 0, 1, 1).data;
    return readColor(`rgba(${red}, ${green}, ${blue}, ${alpha / 255})`);
  };
  return (value) => {
    if (!known.has(value)) known.set(value, readColor(value) ?? paint(value));
    return known.get(value)!;
  };
}

/** The one color that comes closest to a gradient, which a layer cannot have. */
function gradientColor(image: string, read: (value: string) => ReturnType<typeof readColor>): ReturnType<typeof readColor> {
  if (!/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/.test(image)) return null;
  const stops = [...splitTopLevel(image)[0].matchAll(/(?:rgba?|color|okl(?:ch|ab)|l(?:ch|ab)|hsla?)\([^()]*\)/g)]
    .map(([color]) => read(color))
    .filter((color) => color !== null);
  const alpha = stops.reduce((sum, stop) => sum + stop.alpha, 0);
  if (alpha === 0) return null;
  const channels = [1, 3, 5].map((at) => stops.reduce((sum, { hex, alpha: weight }) => sum + Number.parseInt(hex.slice(at, at + 2), 16) * weight, 0) / alpha);
  return readColor(`rgba(${channels.map(Math.round).join(", ")}, ${alpha / stops.length})`);
}

const base64 = (text: string): string => btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));

/** The picture behind an element that shows it once, as an icon or a logo does. */
function backgroundPicture(style: CSSStyleDeclaration): Pick<CapturedLayer, "url" | "source"> | null {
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
      for (const use of element.querySelectorAll("use")) {
        const id = (use.getAttribute("href") ?? use.getAttribute("xlink:href") ?? "").replace(/^#/, "");
        const shape = id && !element.querySelector(`#${CSS.escape(id)}`) ? win.document.getElementById(id) : null;
        if (shape && !copy.querySelector(`#${CSS.escape(id)}`))
          copy.appendChild(win.document.createElementNS("http://www.w3.org/2000/svg", "defs")).append(shape.cloneNode(true));
      }
      return `data:image/svg+xml;base64,${base64(new XMLSerializer().serializeToString(copy))}`;
    }
    const size =
      tag === "IMG"
        ? { w: (element as HTMLImageElement).naturalWidth, h: (element as HTMLImageElement).naturalHeight }
        : { w: (element as HTMLCanvasElement).width, h: (element as HTMLCanvasElement).height };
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

interface Line {
  text: string;
  rect: { left: number; top: number; width: number; height: number };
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

/** How much larger or smaller than its own size a transform shows an element. */
function scaleOf(element: Element, box: DOMRect): number {
  const { offsetWidth, offsetHeight } = element as HTMLElement;
  if (!offsetWidth || !offsetHeight) return 1;
  const [scale, other] = [box.width / offsetWidth, box.height / offsetHeight];
  return Math.abs(scale - other) < 0.05 && Math.abs(scale - 1) > 0.05 ? scale : 1;
}

/** Gives the frame of a page the height its content needs while `measure` runs, for an app that scrolls a part of itself and not its window. */
export function withWholePage<T>(win: Window, measure: () => T): T {
  const frame = win.frameElement as HTMLElement | null;
  const root = win.document.documentElement;
  if (!frame || root.scrollHeight > root.clientHeight) return measure();
  const scroller = [...win.document.body.querySelectorAll("*")].find(
    (element) =>
      element.scrollHeight > element.clientHeight + 1 &&
      element.clientHeight > root.clientHeight / 2 &&
      element.clientWidth > root.clientWidth / 2 &&
      /auto|scroll/.test(win.getComputedStyle(element).overflowY),
  );
  if (!scroller) return measure();
  const { scrollTop, scrollLeft } = scroller;
  const height = frame.style.height;
  frame.style.height = `${Math.min(MAX_HEIGHT, root.clientHeight + scroller.scrollHeight - scroller.clientHeight)}px`;
  try {
    return measure();
  } finally {
    frame.style.height = height;
    scroller.scrollTo({ top: scrollTop, left: scrollLeft, behavior: "instant" });
  }
}

/** The visible page as measured boxes, texts and pictures. */
export function capturePage(win: Window, ignore: (element: Element) => boolean = () => false): PageCapture {
  const doc = win.document;
  const root = doc.documentElement;
  const width = root.clientWidth;
  const height = Math.min(MAX_HEIGHT, Math.max(root.scrollHeight, root.clientHeight));
  const colorOf = colorReader(doc);
  let count = 0;
  let isCut = false;
  /** Where the texts of the element at hand end in an ellipsis. */
  let ellipsisAt = Infinity;

  const place = (box: DOMRect, origin: { x: number; y: number }): Pick<CapturedLayer, "x" | "y" | "w" | "h"> => ({
    x: box.left - origin.x,
    y: box.top - origin.y,
    w: box.width,
    h: box.height,
  });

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
    const elementSelector = selectorFor(element);
    const base = { ...place(box, origin), name: nameOf(element), selector: elementSelector };
    const shadow = parseShadow(style.boxShadow ?? "");
    const tag = element.tagName.toUpperCase();

    if (tag === "SVG" || tag === "IMG" || tag === "CANVAS") {
      if (!isShown || box.width < 1 || box.height < 1) return [];
      count += 1;
      const url = pictureOf(element, win);
      return [
        {
          ...base,
          kind: "image",
          name: tag === "SVG" ? "Icon" : element.getAttribute("alt") || "Picture",
          ...(url
            ? { url }
            : { fill: "#E3E6EC", ...(tag === "IMG" ? { source: (element as HTMLImageElement).currentSrc || (element as HTMLImageElement).src } : {}) }),
        },
      ];
    }

    const back = colorOf(style.backgroundColor);
    const gradient = style.backgroundClip === "text" ? null : gradientColor(style.backgroundImage, colorOf);
    const flat = back && back.alpha > 0 && isShown ? mixed(back, below) : undefined;
    const fill = gradient && isShown ? mixed(gradient, flat ?? below) : flat;
    const sides = (["Top", "Right", "Bottom", "Left"] as const).map((side) => ({
      side,
      width: style[`border${side}Style`] === "none" ? 0 : Number.parseFloat(style[`border${side}Width`]) || 0,
      color: colorOf(style[`border${side}Color`]),
    }));
    const drawn = isShown ? sides.filter((side) => side.width > 0 && side.color && side.color.alpha > 0) : [];
    const isFramed = drawn.length === 4;
    const clips = /hidden|auto|scroll|clip/.test(`${style.overflowX}${style.overflowY}`);
    const isBox = fill !== undefined || isFramed || Number(style.opacity) < 1 || shadow !== null;
    const inner = isBox ? { x: box.left, y: box.top } : origin;
    const behind = fill ?? below;
    const children: CapturedLayer[] = [];
    const scale = scaleOf(element, box);

    let textIndex = 0;
    const addText = (
      text: string,
      rect: { left: number; top: number; width: number; height: number },
      color = style.color,
      selector?: string,
      paint: CSSStyleDeclaration = style,
    ): void => {
      const value = text.replace(/\s+/g, " ").trim();
      const ink = colorOf(color);
      if (!value || !isShown || rect.width < 1 || !ink || ink.alpha === 0) return;
      count += 1;
      const transformed = paint.textTransform === "uppercase" ? value.toUpperCase() : value;
      const align = /center/.test(paint.textAlign) ? "center" : /right|end/.test(paint.textAlign) ? "right" : "left";
      textIndex += 1;
      const fontSize = (Number.parseFloat(paint.fontSize) || 16) * scale;
      const lineHeight = (Number.parseFloat(paint.lineHeight) || 0) * scale;
      const letterSpacing = (Number.parseFloat(paint.letterSpacing) || 0) * scale;
      children.push({
        kind: "text",
        name: value.slice(0, 40),
        x: rect.left - inner.x,
        y: rect.top - inner.y,
        w: rect.width,
        h: rect.height,
        selector: selector ?? `${elementSelector}::text${textIndex}`,
        text: transformed,
        fontSize,
        ...(lineHeight > 0 && rect.height > fontSize * 2 ? { lineHeight: lineHeight / fontSize } : {}),
        ...(letterSpacing ? { letterSpacing } : {}),
        fontWeight: Number(paint.fontWeight) || 400,
        color: mixed(ink, behind),
        align,
      });
    };

    const addPseudo = (which: "::before" | "::after"): void => {
      const pseudo = win.getComputedStyle(element, which);
      if (!pseudo) return;
      if (pseudo.display === "none" || pseudo.visibility === "hidden" || Number(pseudo.opacity) === 0) return;
      const raw = (pseudo.content ?? "").trim();
      if (!raw || raw === "none" || raw === "normal" || raw === '""' || raw === "''") return;
      if (/^(url|attr|counter|counters|image-set|linear-gradient|radial-gradient)\(/i.test(raw)) return;
      let text = raw;
      if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) text = text.slice(1, -1);
      text = text.replace(/\\([\\"'])/g, "$1").replace(/\\A\s?/gi, "\n");
      if (!text.trim()) return;
      let rect = { left: box.left, top: box.top, width: box.width, height: box.height };
      if (which === "::after" && !/absolute|fixed/.test(pseudo.position) && element.childNodes.length > 0) {
        const range = doc.createRange();
        range.selectNodeContents(element);
        const last = [...range.getClientRects()].at(-1);
        const size = (Number.parseFloat(pseudo.fontSize) || 16) * scale;
        if (last)
          rect = { left: last.right + (/^\s/.test(text) ? size * 0.25 : 0), top: last.top, width: estimateTextWidth(text.trim(), size), height: last.height };
      }
      addText(text, rect, pseudo.color || style.color, `${elementSelector}${which}`, pseudo);
    };

    const picture = isShown && box.width >= 1 && box.height >= 1 ? backgroundPicture(style) : null;
    if (picture) {
      count += 1;
      children.push({ ...place(box, inner), kind: "image", name: base.name, selector: `${elementSelector}::background`, ...picture });
    }

    addPseudo("::before");

    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      const field = element as HTMLInputElement;
      if (tag === "INPUT" && /^(checkbox|radio)$/.test(field.type)) {
        if (!isShown || Number(style.opacity) === 0) return [];
        return [
          {
            ...base,
            kind: "box",
            fill: field.checked ? "#1976D2" : "#FFFFFF",
            border: { color: "#767676", width: 1 },
            radius: field.type === "radio" ? box.width / 2 : 2,
          },
        ];
      }
      const text =
        tag === "SELECT"
          ? ((element as HTMLSelectElement).selectedOptions[0]?.text ?? "")
          : field.type === "password"
            ? "•".repeat(field.value.length)
            : field.value;
      const left = box.left + Number.parseFloat(style.paddingLeft || "0") + sides[3].width;
      const size = (Number.parseFloat(style.fontSize) || 16) * 1.3;
      const top = tag === "TEXTAREA" ? box.top + Number.parseFloat(style.paddingTop || "0") : box.top + (box.height - size) / 2;
      addText(
        text || field.placeholder || "",
        { left, top, width: Math.max(1, box.right - left - 4), height: size },
        text ? style.color : "rgb(117, 117, 117)",
      );
    } else {
      const outerEllipsisAt = ellipsisAt;
      if (style.textOverflow === "ellipsis" && clips && element.scrollWidth > element.clientWidth)
        ellipsisAt = box.right - ((Number.parseFloat(style.paddingRight) || 0) + sides[1].width) * scale;
      /** Lines that share their place with other texts, which one box around them would cover. */
      const isMixed = style.display === "inline" || [...element.childNodes].filter((node) => node.nodeType === 1 || node.textContent?.trim()).length > 1;
      for (const node of element.childNodes) {
        if (node.nodeType === 3 && node.textContent?.trim()) {
          const range = doc.createRange();
          range.selectNodeContents(node);
          const rect = range.getBoundingClientRect();
          if (rect.right > ellipsisAt + 1) {
            const line = shortened(node, ellipsisAt, (Number.parseFloat(style.fontSize) || 16) * scale);
            addText(line.text, line.rect);
          } else if (isMixed && rect.height > (Number.parseFloat(style.fontSize) || 16) * scale * 2)
            for (const line of linesOf(node)) addText(line.text, line.rect);
          else addText(node.textContent, rect);
        } else if (node.nodeType === 1) {
          children.push(...visit(node as Element, inner, behind, clips ? box : clip));
        }
      }
      ellipsisAt = outerEllipsisAt;
    }
    addPseudo("::after");
    if (!isFramed) {
      for (const { side, width: thickness, color } of drawn) {
        count += 1;
        const isRow = side === "Top" || side === "Bottom";
        const at = { x: side === "Right" ? box.right - thickness : box.left, y: side === "Bottom" ? box.bottom - thickness : box.top };
        children.push({
          kind: "box",
          name: "Line",
          x: at.x - inner.x,
          y: at.y - inner.y,
          w: isRow ? box.width : thickness,
          h: isRow ? thickness : box.height,
          fill: mixed(color!, behind),
        });
      }
    }
    if (!isBox || box.width < 1 || box.height < 1) return children;
    count += 1;
    const layer: CapturedLayer = { ...base, kind: "box", children };
    if (fill) layer.fill = fill;
    if (isFramed) layer.border = { color: mixed(drawn[0].color!, behind), width: drawn[0].width };
    if (shadow) layer.shadow = shadow;
    const radius = Number.parseFloat(style.borderTopLeftRadius) || 0;
    if (radius > 0) layer.radius = Math.min(radius, box.width / 2, box.height / 2);
    if (Number(style.opacity) < 1) layer.opacity = Number(style.opacity);
    return [layer];
  };

  const page = [doc.body, root].map((element) => colorOf(win.getComputedStyle(element).backgroundColor)).find((color) => color && color.alpha > 0);
  const background = page ? mixed(page, "#FFFFFF") : "#FFFFFF";
  const top = root.getBoundingClientRect();
  const layers = [...doc.body.children].flatMap((element) => visit(element, { x: top.left, y: top.top }, background, null));
  const url = typeof win.location?.href === "string" ? win.location.href : undefined;
  return { title: doc.title, ...(url ? { url } : {}), width, scrollX: win.scrollX, scrollY: win.scrollY, height, background, layers, isCut };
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
      if (!known.has(source))
        known.set(
          source,
          load(source).catch(() => null),
        );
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

const number = (value: unknown, min: number, max: number, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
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
    const box = {
      x: Math.round(number(layer.x, -20000, 20000)),
      y: Math.round(number(layer.y, -20000, 20000)),
      w: Math.max(1, Math.round(number(layer.w, 0, 20000))),
      h: Math.max(1, Math.round(number(layer.h, 0, 20000))),
    };
    const selector = string(layer.selector, "", 300).trim();
    const shadow = sanitizeShadow(layer.shadow);
    const base = {
      ...box,
      name: string(layer.name, "Layer", 60) || "Layer",
      opacity: number(layer.opacity, 0, 1, 1),
      ...(selector ? { selector } : {}),
      ...(shadow ? { shadow } : {}),
    };
    if (layer.kind === "text") {
      const fontSize = Math.round(number(layer.fontSize, 1, 400, 16));
      // Fonts differ a little between the page and the canvas; a line must not wrap because of it.
      const isLine = box.h < fontSize * 2;
      const align = layer.align === "center" || layer.align === "right" ? layer.align : "left";
      const text = string(layer.text, "");
      const fontWeight = number(layer.fontWeight, 100, 900, 400);
      const letterSpacing = number(layer.letterSpacing, -20, 100);
      const lineHeight = number(layer.lineHeight, 0, 10);
      const extra = isLine ? Math.ceil(Math.max(box.w * 0.08, estimateTextWidth(text, fontSize, fontWeight, letterSpacing) - box.w)) + 2 : 0;
      const x = box.x - (align === "center" ? Math.floor(extra / 2) : align === "right" ? extra : 0);
      return [
        createNode("text", {
          ...base,
          x,
          w: box.w + extra,
          text,
          fontSize,
          fontWeight,
          ...(lineHeight ? { lineHeight: Math.round(lineHeight * 100) / 100 } : {}),
          ...(letterSpacing ? { letterSpacing: Math.round(letterSpacing * 100) / 100 } : {}),
          textColor: hex(layer.color, "#1A1C22"),
          align,
        }),
      ];
    }
    const children = Array.isArray(layer.children) ? layer.children.flatMap(build) : [];
    const border =
      layer.border && typeof layer.border === "object"
        ? { color: hex(layer.border.color, "#C4C4C4"), width: Math.max(1, Math.round(number(layer.border.width, 0, 100, 1))) }
        : null;
    const look = { ...base, fill: hex(layer.fill, "none"), radius: Math.round(number(layer.radius, 0, 2000)), border };
    const url = layer.kind === "image" && typeof layer.url === "string" && layer.url.length <= MAX_PICTURE && IMAGE_URL.test(layer.url) ? layer.url : null;
    if (url) return [createNode("rect", { ...look, image: imageName(url) })];
    return [createNode(children.length > 0 ? "frame" : "rect", { ...look, children })];
  };

  const liveUrl = string(capture.url, "", 500).trim();
  const screen = createNode("frame", {
    name: string(capture.title, "", 60).trim() || "Captured page",
    w: Math.round(number(capture.width, 100, 10000, 1280)),
    h: Math.round(number(capture.height, 100, MAX_HEIGHT, 800)),
    fill: hex(capture.background, "#FFFFFF"),
    radius: 0,
    selector: "body",
    ...(liveUrl ? { liveUrl } : {}),
    children: capture.layers.flatMap(build),
  });
  return { screen, images };
}

function sanitizeShadow(value: unknown): BoxShadow | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<BoxShadow>;
  if (typeof raw.color !== "string" || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(raw.color)) return undefined;
  return {
    x: number(raw.x, -1000, 1000, 0),
    y: number(raw.y, -1000, 1000, 0),
    blur: number(raw.blur, 0, 1000, 0),
    spread: number(raw.spread, -1000, 1000, 0),
    color: raw.color.toUpperCase(),
  };
}

export interface CaptureResult {
  screen: DesignNode;
  images: Record<string, string>;
  updated: boolean;
}

function syncCaptured(existing: DesignNode, captured: DesignNode, isRoot = false): void {
  const manual = existing.children.filter((child) => !child.selector);
  const matched = new Map<string, DesignNode>();
  for (const child of existing.children) if (child.selector) matched.set(child.selector, child);
  const record = existing as unknown as Record<string, unknown>;
  for (const key of Object.keys(existing)) {
    if (key === "id" || key === "children" || key === "name" || key === "screen") continue;
    if (isRoot && (key === "x" || key === "y")) continue;
    delete record[key];
  }
  for (const [key, value] of Object.entries(captured)) {
    if (key === "id" || key === "children" || key === "name" || key === "screen") continue;
    if (isRoot && (key === "x" || key === "y")) continue;
    record[key] = structuredClone(value);
  }
  const next: DesignNode[] = [];
  for (const child of captured.children) {
    const old = child.selector ? matched.get(child.selector) : undefined;
    if (old) {
      matched.delete(child.selector!);
      syncCaptured(old, child);
      next.push(old);
    } else {
      next.push(child);
    }
  }
  existing.children = [...next, ...manual];
}

/**
 * Adds a captured page to a design, or updates the screen previously captured
 * from the same URL: layers with the same DOM selector keep their ids and stay
 * in place while geometry, text, pictures and styles follow the page, and
 * layers added by hand (without a selector) are kept.
 */
export function captureIntoDesign(doc: DesignDoc, data: unknown): CaptureResult | null {
  const captured = screenFromCapture(data, doc);
  if (!captured || captured.screen.children.length === 0) return null;
  const { screen, images } = captured;
  const byUrl = new Map<string, string>();
  for (const [name, url] of Object.entries(doc.images ?? {})) if (!byUrl.has(url)) byUrl.set(url, name);
  const remap = new Map<string, string>();
  for (const [name, url] of Object.entries(images)) {
    const existing = byUrl.get(url);
    if (existing) remap.set(name, existing);
  }
  if (remap.size > 0) {
    walkNodes([screen], (node) => {
      if (node.image && remap.has(node.image)) node.image = remap.get(node.image);
    });
    for (const name of remap.keys()) delete images[name];
  }
  const existing = screen.liveUrl ? (doc.root.find((node) => node.type === "frame" && node.liveUrl === screen.liveUrl) ?? null) : null;
  if (existing) {
    syncCaptured(existing, screen, true);
    if (Object.keys(images).length > 0) doc.images = { ...(doc.images ?? {}), ...images };
    return { screen: existing, images, updated: true };
  }
  placeBeside(doc, [screen]);
  doc.root.push(screen);
  if (Object.keys(images).length > 0) doc.images = { ...(doc.images ?? {}), ...images };
  return { screen, images, updated: false };
}
