// Icon catalogs for the design editor: the complete MUI icon set, loaded from
// the vendored data file, and Iconify's sets, fetched from its public API on
// demand. Pure string data - the canvas and the panels turn it into SVG.
//
// Everything is cached per catalog instance and announced through revision
// bumps, so an async load can repaint the canvas and the panels.

import type { IconRef } from "./model.ts";
import { decodeBase64Bytes, embeddedAssets } from "./embedded.ts";

export const MUI_VARIANTS = ["filled", "outlined", "rounded", "sharp", "twoTone"] as const;
export type MuiVariant = (typeof MUI_VARIANTS)[number];

export const MUI_VARIANT_LABELS: Record<MuiVariant, string> = {
  filled: "Filled",
  outlined: "Outlined",
  rounded: "Rounded",
  sharp: "Sharp",
  twoTone: "Two-tone",
};

export const ICONIFY_API = "https://api.iconify.design";
export const MUI_DATA_URL = "./data/mui-icons.json.gz";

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
  muiUrl?: string;
  iconifyApi?: string;
}

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export function isMuiVariant(value: unknown): value is MuiVariant {
  return typeof value === "string" && (MUI_VARIANTS as readonly string[]).includes(value);
}

/** Stable identity of an icon reference, for caches and DOM keys. */
export function iconKey(ref: IconRef): string {
  if (ref.library === "mui") return `mui:${ref.name}:${ref.variant ?? "filled"}`;
  return `iconify:${ref.set}:${ref.name}`;
}

/** Human-readable form, e.g. "Home · MUI filled" or "mdi:home". */
export function iconLabel(ref: IconRef): string {
  if (ref.library === "mui") return `${ref.name} · MUI ${ref.variant ?? "filled"}`;
  return `${ref.set}:${ref.name}`;
}

/**
 * Reads an icon reference from words: "mui Home filled", "iconify mdi home",
 * "mdi:home" or a bare MUI name like "Home".
 */
export function parseIconRef(text: string): IconRef | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const [head, second, third] = words;
  if (head.toLowerCase() === "mui" && second) {
    return { library: "mui", name: second, variant: isMuiVariant(third) ? third : "filled" };
  }
  if (head.toLowerCase() === "iconify" && second && third) {
    return { library: "iconify", set: second, name: third };
  }
  if (words.length === 1 && head.includes(":")) {
    const [set, ...rest] = head.split(":");
    if (set && rest.length > 0) return { library: "iconify", set, name: rest.join(":") };
  }
  return { library: "mui", name: head, variant: isMuiVariant(second) ? second : "filled" };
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

// ------------------------------------------------------------ MUI data

export interface MuiIconFile {
  version: string;
  source: string;
  icons: Record<string, Partial<Record<MuiVariant, string>>>;
}

export function parseMuiData(json: string): MuiIconFile {
  const value = JSON.parse(json) as Partial<MuiIconFile>;
  if (!value || typeof value !== "object" || !value.icons || typeof value.icons !== "object") {
    throw new Error("not MUI icon data: expected { icons: { Name: { variant: markup } } }");
  }
  return { version: value.version ?? "unknown", source: value.source ?? "@mui/icons-material", icons: value.icons };
}

async function gunzipText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (typeof Bun !== "undefined") return new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(bytes)));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

// ------------------------------------------------------------ catalog

interface IconifyResponse {
  prefix: string;
  width?: number;
  height?: number;
  icons?: Record<string, { body: string; width?: number; height?: number }>;
  aliases?: Record<string, { parent: string }>;
}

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
  private muiUrl: string;
  private iconifyApi: string;
  private listeners = new Set<() => void>();

  private mui: MuiIconFile | null = null;
  private muiPending: Promise<void> | null = null;
  private muiNamesCache: string[] | null = null;
  private muiGlyphCache = new Map<string, IconGlyph | null>();
  private collectionMap = new Map<string, IconifyCollection>();
  private collectionsPending: Promise<void> | null = null;
  private setNames = new Map<string, string[]>();
  private setPending = new Map<string, Promise<void>>();
  private searchResults = new Map<string, string[]>();
  private searchPending = new Map<string, Promise<void>>();
  private glyphs = new Map<string, IconGlyph>();
  private glyphPending = new Map<string, Promise<void>>();
  private errors = new Map<string, string>();
  private last: IconRef = { library: "mui", name: "Star", variant: "filled" };

  constructor(options: IconCatalogOptions = {}) {
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.muiUrl = options.muiUrl ?? MUI_DATA_URL;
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

  /** Last load error for a source ("mui" or an Iconify set prefix), if any. */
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

  // MUI ------------------------------------------------------------

  muiReady(): boolean {
    return this.mui !== null;
  }

  /** Version of the vendored @mui/icons-material data, once loaded. */
  muiVersion(): string {
    return this.mui?.version ?? "";
  }

  /** Every MUI icon name, sorted. Empty until the data is loaded. */
  muiNames(): string[] {
    if (!this.mui) return [];
    return (this.muiNamesCache ??= Object.keys(this.mui.icons).sort());
  }

  loadMui(): Promise<void> {
    if (this.mui || this.errors.has("mui")) return Promise.resolve();
    this.muiPending ??= (async () => {
      try {
        const embedded = embeddedAssets()?.muiIconsGzipBase64;
        if (embedded) {
          this.mui = parseMuiData(await gunzipText(decodeBase64Bytes(embedded)));
        } else {
          const response = await this.request(this.muiUrl);
          if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${this.muiUrl}`);
          const bytes = new Uint8Array(await response.arrayBuffer());
          this.mui = parseMuiData(await gunzipText(bytes));
        }
        this.muiNamesCache = null;
        this.muiGlyphCache.clear();
        this.errors.delete("mui");
      } catch (error) {
        this.errors.set("mui", error instanceof Error ? error.message : String(error));
      } finally {
        this.muiPending = null;
        this.bump();
      }
    })();
    return this.muiPending;
  }

  /** Adopts already-loaded MUI data (a bundled catalog, or a test). */
  useMuiData(data: MuiIconFile): void {
    this.mui = data;
    this.muiNamesCache = null;
    this.muiGlyphCache.clear();
    this.errors.delete("mui");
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
    const cached = this.setNames.get(prefix);
    if (cached || this.errors.has(prefix)) return Promise.resolve();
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
    if (ref.library === "mui") {
      const variant = isMuiVariant(ref.variant) ? ref.variant : "filled";
      const cacheKey = `${ref.name}|${variant}`;
      const cached = this.muiGlyphCache.get(cacheKey);
      if (cached !== undefined) return cached;
      const variants = this.mui?.icons[ref.name];
      const body = variants ? (variants[variant] ?? variants.filled ?? Object.values(variants)[0]) : undefined;
      const glyph = body ? { body, width: 24, height: 24 } : null;
      this.muiGlyphCache.set(cacheKey, glyph);
      return glyph;
    }
    return this.glyphs.get(`${ref.set}:${ref.name}`) ?? null;
  }

  /** Stores a glyph in the cache - used when a load resolves, and by tests. */
  cacheGlyph(ref: IconRef, glyph: IconGlyph): void {
    if (ref.library === "iconify") this.glyphs.set(`${ref.set}:${ref.name}`, glyph);
  }

  /** Starts the loads an icon needs and settles when they finish. */
  ensure(refs: IconRef[]): Promise<void> {
    const loads: Promise<void>[] = [];
    if (refs.some((ref) => ref.library === "mui") && !this.mui) loads.push(this.loadMui());

    const bySet = new Map<string, Set<string>>();
    for (const ref of refs) {
      if (ref.library !== "iconify") continue;
      if (this.glyphs.has(`${ref.set}:${ref.name}`)) continue;
      let names = bySet.get(ref.set);
      if (!names) bySet.set(ref.set, (names = new Set()));
      names.add(ref.name);
    }
    for (const [set, names] of bySet) loads.push(this.loadGlyphs(set, [...names]));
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
          const value = (await this.json(
            `${this.iconifyApi}/${encodeURIComponent(set)}.json?icons=${chunk.map(encodeURIComponent).join(",")}`,
          )) as IconifyResponse;
          const width = value.width ?? 24;
          const height = value.height ?? width;
          for (const name of chunk) {
            const icon = value.icons?.[name];
            const alias = icon ? undefined : value.aliases?.[name];
            const parent = alias ? value.icons?.[alias.parent] : undefined;
            const body = icon?.body ?? parent?.body;
            if (!body) continue;
            this.glyphs.set(`${set}:${name}`, {
              body: sanitizeIconBody(body),
              width: icon?.width ?? parent?.width ?? width,
              height: icon?.height ?? parent?.height ?? height,
            });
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
