// Reads icons out of a set in Iconify's JSON format.

/** One icon as SVG children plus the viewBox they were drawn for. */
export interface IconGlyph {
  body: string;
  width: number;
  height: number;
}

const ALLOWED_TAGS = new Set([
  "path",
  "circle",
  "rect",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "g",
  "defs",
  "mask",
  "clipPath",
  "linearGradient",
  "radialGradient",
  "stop",
  "use",
  "title",
]);

/** Keeps only harmless SVG shape markup in an icon's children. */
export function sanitizeIconBody(body: string): string {
  return body
    .replace(/<\/?([a-zA-Z][\w:-]*)[^>]*>/g, (tag: string, name: string) => (ALLOWED_TAGS.has(name) ? tag : ""))
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/(?:xlink:)?href\s*=\s*"(?!#)[^"]*"/gi, "");
}

interface IconifyIcon {
  body: string;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  hFlip?: boolean;
  vFlip?: boolean;
  /** Quarter turns, clockwise. */
  rotate?: number;
}

type IconifyAlias = Partial<IconifyIcon> & { parent: string };

/** Icons of one set, as Iconify's API and its npm packages deliver them. */
export interface IconSetData {
  prefix: string;
  width?: number;
  height?: number;
  icons: Record<string, IconifyIcon>;
  aliases?: Record<string, IconifyAlias>;
}

export function parseIconSet(json: string): IconSetData {
  const value = JSON.parse(json) as Partial<IconSetData> | null;
  if (!value || typeof value.prefix !== "string" || !value.icons || typeof value.icons !== "object") {
    throw new Error("not an Iconify icon set: expected { prefix, icons: { name: { body } } }");
  }
  return value as IconSetData;
}

const MAX_ALIAS_DEPTH = 5;

/** One icon of a set, with aliases followed and their flips and turns applied. */
export function glyphOf(data: IconSetData, name: string): IconGlyph | null {
  let flipX = false;
  let flipY = false;
  let turns = 0;
  let size: Partial<IconifyIcon> = {};
  for (let depth = 0; depth <= MAX_ALIAS_DEPTH; depth += 1) {
    const icon = Object.hasOwn(data.icons, name) ? data.icons[name] : undefined;
    const alias = !icon && data.aliases && Object.hasOwn(data.aliases, name) ? data.aliases[name] : undefined;
    const entry = icon ?? alias;
    if (!entry) return null;
    flipX = flipX !== (entry.hFlip ?? false);
    flipY = flipY !== (entry.vFlip ?? false);
    turns += entry.rotate ?? 0;
    size = { ...entry, ...size };
    if (alias) {
      name = alias.parent;
      continue;
    }
    const width = size.width ?? data.width ?? 16;
    const height = size.height ?? data.height ?? 16;
    return placeGlyph(sanitizeIconBody(icon!.body), { left: size.left ?? 0, top: size.top ?? 0, width, height, flipX, flipY, turns: turns % 4 });
  }
  return null;
}

interface Placement {
  left: number;
  top: number;
  width: number;
  height: number;
  flipX: boolean;
  flipY: boolean;
  turns: number;
}

function placeGlyph(body: string, { left, top, width, height, flipX, flipY, turns }: Placement): IconGlyph {
  const steps: string[] = [];
  if (turns === 1) steps.push(`translate(${height} 0) rotate(90)`);
  if (turns === 2) steps.push(`translate(${width} ${height}) rotate(180)`);
  if (turns === 3) steps.push(`translate(0 ${width}) rotate(-90)`);
  if (flipX) steps.push(`translate(${width} 0) scale(-1 1)`);
  if (flipY) steps.push(`translate(0 ${height}) scale(1 -1)`);
  if (left !== 0 || top !== 0) steps.push(`translate(${-left} ${-top})`);
  const sideways = turns % 2 === 1;
  return {
    body: steps.length > 0 ? `<g transform="${steps.join(" ")}">${body}</g>` : body,
    width: sideways ? height : width,
    height: sideways ? width : height,
  };
}
