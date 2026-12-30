// Icons for the design editor, all from Iconify: Google's Material Icons - the
// ones MUI ships - from a bundled copy of the set, every other set from
// Iconify's public API on demand. Pure string data - the canvas and the panels
// turn it into SVG.
//
// Everything is cached per catalog instance and announced through revision
// bumps, so an async load can repaint the canvas and the panels.

import type { IconRef } from "../design/model.ts";
import { decodeBase64Bytes, embeddedAssets } from "../design/embedded.ts";
import { isMuiVariant, MUI_SET, muiIcon, muiNameOf, muiNames } from "./mui-icons.ts";

/** What an icon layer shows until somebody picks an icon. */
export const DEFAULT_ICON: IconRef = muiIcon("Star");

const ICONIFY_API = "https://api.iconify.design";
/** Sets that ship with the editor, in Iconify's JSON format, and work offline. */
const BUNDLED_SETS: Readonly<Record<string, string>> = { [MUI_SET]: "./data/icons-ic.json.gz" };

/** One icon as SVG children plus the viewBox they were drawn for. */
export interface IconGlyph {
  body: string;
  width: number;
  height: number;
}

export interface IconifyCollection {
  prefix: string;
  name: string;
  total: number;
  category?: string;
  palette?: boolean;
  samples?: string[];
}

export interface IconCatalogOptions {
  fetch?: FetchLike;
  bundled?: Readonly<Record<string, string>>;
  iconifyApi?: string;
}

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Stable identity of an icon reference, for caches and DOM keys. */
export function iconKey(ref: IconRef): string {
  return `${ref.set}:${ref.name}`;
}

/** Short name for layers: the MUI name where there is one, else "mdi:home". */
export function iconName(ref: IconRef): string {
  return muiNameOf(ref)?.name ?? iconKey(ref);
}

/** Human-readable form, e.g. "Home · MUI filled" or "mdi:home". */
export function iconLabel(ref: IconRef): string {
  const mui = muiNameOf(ref);
  return mui ? `${mui.name} · MUI ${mui.variant}` : iconKey(ref);
}

/**
 * Reads an icon reference from words: "mdi:home", "iconify mdi home",
 * "mui Home outlined" or a bare MUI name like "Home".
 */
export function parseIconRef(text: string): IconRef | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const [head, second, third] = words;
  if (head.toLowerCase() === "mui" && second) return muiIcon(second, isMuiVariant(third) ? third : "filled");
  if (head.toLowerCase() === "iconify" && second && third) return { set: second, name: third };
  if (words.length === 1 && head.includes(":")) {
    const [set, ...rest] = head.split(":");
    if (set && rest.length > 0) return { set, name: rest.join(":") };
  }
  return muiIcon(head, isMuiVariant(second) ? second : "filled");
}

// ------------------------------------------------------------ markup safety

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

// ------------------------------------------------------------ Iconify data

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

async function gunzipText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (typeof Bun !== "undefined") return new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(bytes)));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

// ------------------------------------------------------------ catalog

interface IconifyCollectionResponse {
  prefix: string;
  total?: number;
  title?: string;
  categories?: Record<string, string[]>;
  uncategorized?: string[];
  aliases?: Record<string, string>;
  hidden?: string[];
}

export class IconCatalog {
  revision = 0;
  private fetchImpl: FetchLike;
  private bundledUrls: Readonly<Record<string, string>>;
  private iconifyApi: string;
  private listeners = new Set<() => void>();

  private bundledSets = new Map<string, IconSetData>();
  private muiNameCache: { icons: string[]; names: string[] } | null = null;
  private bundledPending = new Map<string, Promise<void>>();
  private collectionMap = new Map<string, IconifyCollection>();
  private collectionsPending: Promise<void> | null = null;
  private setNames = new Map<string, string[]>();
  private setPending = new Map<string, Promise<void>>();
  private searchResults = new Map<string, string[]>();
  private searchPending = new Map<string, Promise<void>>();
  private glyphs = new Map<string, IconGlyph>();
  private glyphPending = new Map<string, Promise<void>>();
  private errors = new Map<string, string>();
  private last: IconRef = DEFAULT_ICON;

  constructor(options: IconCatalogOptions = {}) {
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.bundledUrls = options.bundled ?? BUNDLED_SETS;
    this.iconifyApi = options.iconifyApi ?? ICONIFY_API;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private bump(): void {
    this.revision += 1;
    for (const listener of this.listeners) listener();
  }

  /** Last load error for a source (a set prefix, "iconify" or "search"), if any. */
  failure(source: string): string | null {
    const exact = this.errors.get(source);
    if (exact !== undefined) return exact;
    const prefix = source === "search" ? "search:" : `glyphs:${source}:`;
    for (const [key, message] of this.errors) if (key.startsWith(prefix)) return message;
    return null;
  }

  clearFailure(source: string): void {
    this.errors.delete(source);
    const prefix = source === "search" ? "search:" : `glyphs:${source}:`;
    for (const key of [...this.errors.keys()]) if (key.startsWith(prefix)) this.errors.delete(key);
  }

  /** Last load error for one search query, if any. */
  searchFailure(query: string, limit = 120): string | null {
    return this.errors.get(`search:${limit}:${query}`) ?? null;
  }

  clearSearchFailure(query: string, limit = 120): void {
    this.errors.delete(`search:${limit}:${query}`);
  }

  private request(url: string): Promise<Response> {
    return this.fetchImpl(url);
  }

  private async json(url: string): Promise<unknown> {
    const response = await this.request(url);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} from ${url}`);
    return (await response.json()) as unknown;
  }

  /** Last icon the user picked - the icon tool places it. */
  lastIcon(): IconRef {
    return this.last;
  }

  rememberIcon(ref: IconRef): void {
    this.last = ref;
  }

  // Bundled sets ---------------------------------------------------

  private loadBundled(prefix: string): Promise<void> {
    if (this.bundledSets.has(prefix) || this.errors.has(prefix)) return Promise.resolve();
    let pending = this.bundledPending.get(prefix);
    if (pending) return pending;
    pending = (async () => {
      try {
        this.adopt(parseIconSet(await gunzipText(await this.bundledBytes(prefix))));
      } catch (error) {
        this.errors.set(prefix, error instanceof Error ? error.message : String(error));
      } finally {
        this.bundledPending.delete(prefix);
        this.bump();
      }
    })();
    this.bundledPending.set(prefix, pending);
    return pending;
  }

  /** The compressed set: part of the page in a single-file build, else fetched. */
  private async bundledBytes(prefix: string): Promise<Uint8Array<ArrayBuffer>> {
    const embedded = prefix === MUI_SET ? embeddedAssets()?.muiIconsGzipBase64 : undefined;
    if (embedded) return decodeBase64Bytes(embedded);
    const response = await this.request(this.bundledUrls[prefix]);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${this.bundledUrls[prefix]}`);
    return new Uint8Array(await response.arrayBuffer());
  }

  private adopt(data: IconSetData): void {
    this.bundledSets.set(data.prefix, data);
    this.setNames.set(data.prefix, [...Object.keys(data.icons), ...Object.keys(data.aliases ?? {})].sort());
    this.errors.delete(data.prefix);
  }

  /** Every MUI icon name, or null until the set is loaded. */
  muiNames(): string[] | null {
    const icons = this.collectionNames(MUI_SET);
    if (!icons) return null;
    if (this.muiNameCache?.icons !== icons) this.muiNameCache = { icons, names: muiNames(icons) };
    return this.muiNameCache.names;
  }

  /** Adopts an already-loaded set (a bundled catalog, or a test). */
  useSet(data: IconSetData): void {
    this.adopt(data);
    this.bump();
  }

  // Iconify --------------------------------------------------------

  collections(): IconifyCollection[] {
    return [...this.collectionMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  loadCollections(): Promise<void> {
    if (this.collectionMap.size > 0 || this.errors.has("iconify")) return Promise.resolve();
    this.collectionsPending ??= (async () => {
      try {
        const value = (await this.json(`${this.iconifyApi}/collections`)) as Record<string, Omit<IconifyCollection, "prefix">>;
        for (const [prefix, info] of Object.entries(value)) {
          this.collectionMap.set(prefix, {
            prefix,
            name: info.name ?? prefix,
            total: info.total ?? 0,
            category: info.category,
            palette: info.palette,
            samples: info.samples,
          });
        }
        this.errors.delete("iconify");
      } catch (error) {
        this.errors.set("iconify", error instanceof Error ? error.message : String(error));
      } finally {
        this.collectionsPending = null;
        this.bump();
      }
    })();
    return this.collectionsPending;
  }

  /** A set's icon names (aliases included), or null until loaded. */
  collectionNames(prefix: string): string[] | null {
    const names = this.setNames.get(prefix);
    if (names) return names;
    if (!this.errors.has(prefix)) void this.loadCollection(prefix);
    return null;
  }

  loadCollection(prefix: string): Promise<void> {
    if (this.setNames.has(prefix) || this.errors.has(prefix)) return Promise.resolve();
    if (Object.hasOwn(this.bundledUrls, prefix)) return this.loadBundled(prefix);
    let pending = this.setPending.get(prefix);
    if (pending) return pending;
    pending = (async () => {
      try {
        const value = (await this.json(`${this.iconifyApi}/collection?prefix=${encodeURIComponent(prefix)}`)) as IconifyCollectionResponse;
        const hidden = new Set(value.hidden ?? []);
        const names = new Set<string>();
        for (const list of Object.values(value.categories ?? {})) for (const name of list) names.add(name);
        for (const name of value.uncategorized ?? []) names.add(name);
        for (const name of Object.keys(value.aliases ?? {})) names.add(name);
        this.setNames.set(prefix, [...names].filter((name) => !hidden.has(name)).sort());
        this.errors.delete(prefix);
      } catch (error) {
        this.errors.set(prefix, error instanceof Error ? error.message : String(error));
      } finally {
        this.setPending.delete(prefix);
        this.bump();
      }
    })();
    this.setPending.set(prefix, pending);
    return pending;
  }

  /** Search results for a query, or null until loaded. */
  search(query: string, limit = 120): string[] | null {
    const key = `${limit}:${query}`;
    const results = this.searchResults.get(key);
    if (results) return results;
    if (!this.errors.has(`search:${key}`)) void this.loadSearch(query, limit);
    return null;
  }

  loadSearch(query: string, limit = 120): Promise<void> {
    const key = `${limit}:${query}`;
    const errorKey = `search:${key}`;
    if (this.searchResults.has(key) || this.errors.has(errorKey)) return Promise.resolve();
    let pending = this.searchPending.get(key);
    if (pending) return pending;
    pending = (async () => {
      try {
        const value = (await this.json(`${this.iconifyApi}/search?query=${encodeURIComponent(query)}&limit=${limit}`)) as { icons?: string[] };
        this.searchResults.set(key, value.icons ?? []);
        this.errors.delete(errorKey);
      } catch (error) {
        this.errors.set(errorKey, error instanceof Error ? error.message : String(error));
      } finally {
        this.searchPending.delete(key);
        this.bump();
      }
    })();
    this.searchPending.set(key, pending);
    return pending;
  }

  // Shared ---------------------------------------------------------

  /** The icon's SVG children when already cached. */
  glyph(ref: IconRef): IconGlyph | null {
    const key = iconKey(ref);
    const cached = this.glyphs.get(key);
    if (cached) return cached;
    const bundled = this.bundledSets.get(ref.set);
    const glyph = bundled ? glyphOf(bundled, ref.name) : null;
    if (glyph) this.glyphs.set(key, glyph);
    return glyph;
  }

  /** Stores a glyph in the cache - used by tests. */
  cacheGlyph(ref: IconRef, glyph: IconGlyph): void {
    this.glyphs.set(iconKey(ref), glyph);
  }

  /** Starts the loads an icon needs and settles when they finish. */
  ensure(refs: IconRef[]): Promise<void> {
    const bySet = new Map<string, Set<string>>();
    for (const ref of refs) {
      if (this.bundledSets.has(ref.set) || this.glyphs.has(iconKey(ref))) continue;
      let names = bySet.get(ref.set);
      if (!names) bySet.set(ref.set, (names = new Set()));
      names.add(ref.name);
    }
    const loads = [...bySet].map(([set, names]) => (Object.hasOwn(this.bundledUrls, set) ? this.loadBundled(set) : this.loadGlyphs(set, [...names])));
    return Promise.all(loads).then(() => undefined);
  }

  private loadGlyphs(set: string, names: string[]): Promise<void> {
    const missing = names.filter((name) => !this.glyphs.has(`${set}:${name}`));
    if (missing.length === 0) return Promise.resolve();
    const key = `${set}:${missing.sort().join(",")}`;
    const errorKey = `glyphs:${key}`;
    if (this.errors.has(errorKey)) return Promise.resolve();
    let pending = this.glyphPending.get(key);
    if (pending) return pending;
    pending = (async () => {
      try {
        const chunks: string[][] = [];
        for (let index = 0; index < missing.length; index += 50) chunks.push(missing.slice(index, index + 50));
        for (const chunk of chunks) {
          const url = `${this.iconifyApi}/${encodeURIComponent(set)}.json?icons=${chunk.map(encodeURIComponent).join(",")}`;
          const data = (await this.json(url)) as IconSetData;
          for (const name of chunk) {
            const glyph = glyphOf({ ...data, icons: data.icons ?? {} }, name);
            if (glyph) this.glyphs.set(`${set}:${name}`, glyph);
          }
        }
        this.errors.delete(errorKey);
      } catch (error) {
        this.errors.set(errorKey, error instanceof Error ? error.message : String(error));
      } finally {
        this.glyphPending.delete(key);
        this.bump();
      }
    })();
    this.glyphPending.set(key, pending);
    return pending;
  }
}

export const icons = new IconCatalog();
