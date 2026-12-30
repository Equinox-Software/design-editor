// Icons for the design editor, all from Iconify: Google's Material Icons - the
// ones MUI ships - from a bundled copy of the set, every other set from
// Iconify's public API on demand. Pure string data - the canvas and the panels
// turn it into SVG.
//
// Everything is cached per catalog instance and announced through revision
// bumps, so an async load can repaint the canvas and the panels.

import { errorMessage } from "../../shared/text.ts";
import type { IconRef } from "../design/model.ts";
import { decodeBase64Bytes, embeddedAssets } from "../design/embedded.ts";
import { MUI_SET, muiNames } from "./mui-icons.ts";
import { type IconSetData, type IconGlyph, parseIconSet, glyphOf } from "./icon-set.ts";
import { DEFAULT_ICON, iconKey } from "./icon-ref.ts";

const GLYPHS_PER_REQUEST = 50;
const ICONIFY_API = "https://api.iconify.design";
/** Sets that ship with the editor, in Iconify's JSON format, and work offline. */
const BUNDLED_SETS: Readonly<Record<string, string>> = { [MUI_SET]: "./data/icons-ic.json.gz" };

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

async function gunzipText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (typeof Bun !== "undefined") return new TextDecoder().decode(Bun.gunzipSync(new Uint8Array(bytes)));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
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
  private bundledUrls: Readonly<Record<string, string>>;
  private iconifyApi: string;
  private listeners = new Set<() => void>();

  private bundledSets = new Map<string, IconSetData>();
  private muiNameCache: { icons: string[]; names: string[] } | null = null;
  private collectionMap = new Map<string, IconifyCollection>();
  private setNames = new Map<string, string[]>();
  private searchResults = new Map<string, string[]>();
  private glyphs = new Map<string, IconGlyph>();
  /** Loads that are under way, by the source they come from. */
  private pending = new Map<string, Promise<void>>();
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

  /** Loads from a source, unless that already happens or failed before; a failure is kept until it is cleared. */
  private load(source: string, work: () => Promise<void>): Promise<void> {
    if (this.errors.has(source)) return Promise.resolve();
    const known = this.pending.get(source);
    if (known) return known;
    const loading = work()
      .then(
        () => void this.errors.delete(source),
        (error: unknown) => void this.errors.set(source, errorMessage(error)),
      )
      .finally(() => {
        this.pending.delete(source);
        this.bump();
      });
    this.pending.set(source, loading);
    return loading;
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

  private async json(url: string): Promise<unknown> {
    const response = await this.fetchImpl(url);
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
    if (this.bundledSets.has(prefix)) return Promise.resolve();
    return this.load(prefix, async () => this.adopt(parseIconSet(await gunzipText(await this.bundledBytes(prefix)))));
  }

  /** The compressed set: part of the page in a single-file build, else fetched. */
  private async bundledBytes(prefix: string): Promise<Uint8Array<ArrayBuffer>> {
    const embedded = prefix === MUI_SET ? embeddedAssets()?.muiIconsGzipBase64 : undefined;
    if (embedded) return decodeBase64Bytes(embedded);
    const response = await this.fetchImpl(this.bundledUrls[prefix]);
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
    if (this.collectionMap.size > 0) return Promise.resolve();
    return this.load("iconify", async () => {
      const value = (await this.json(`${this.iconifyApi}/collections`)) as Record<string, Omit<IconifyCollection, "prefix">>;
      for (const [prefix, { name = prefix, total = 0, category, palette, samples }] of Object.entries(value))
        this.collectionMap.set(prefix, { prefix, name, total, category, palette, samples });
    });
  }

  /** A set's icon names (aliases included), or null until loaded. */
  collectionNames(prefix: string): string[] | null {
    const names = this.setNames.get(prefix);
    if (names) return names;
    if (!this.errors.has(prefix)) void this.loadCollection(prefix);
    return null;
  }

  loadCollection(prefix: string): Promise<void> {
    if (this.setNames.has(prefix)) return Promise.resolve();
    if (Object.hasOwn(this.bundledUrls, prefix)) return this.loadBundled(prefix);
    return this.load(prefix, async () => {
      const value = (await this.json(`${this.iconifyApi}/collection?prefix=${encodeURIComponent(prefix)}`)) as IconifyCollectionResponse;
      const hidden = new Set(value.hidden ?? []);
      const names = new Set([...Object.values(value.categories ?? {}).flat(), ...(value.uncategorized ?? []), ...Object.keys(value.aliases ?? {})]);
      this.setNames.set(prefix, [...names].filter((name) => !hidden.has(name)).sort());
    });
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
    if (this.searchResults.has(key)) return Promise.resolve();
    return this.load(`search:${key}`, async () => {
      const value = (await this.json(`${this.iconifyApi}/search?query=${encodeURIComponent(query)}&limit=${limit}`)) as { icons?: string[] };
      this.searchResults.set(key, value.icons ?? []);
    });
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
    const missing = names.filter((name) => !this.glyphs.has(`${set}:${name}`)).sort();
    if (missing.length === 0) return Promise.resolve();
    return this.load(`glyphs:${set}:${missing.join(",")}`, async () => {
      for (let start = 0; start < missing.length; start += GLYPHS_PER_REQUEST) {
        const chunk = missing.slice(start, start + GLYPHS_PER_REQUEST);
        const data = (await this.json(`${this.iconifyApi}/${encodeURIComponent(set)}.json?icons=${chunk.map(encodeURIComponent).join(",")}`)) as IconSetData;
        for (const name of chunk) {
          const glyph = glyphOf({ ...data, icons: data.icons ?? {} }, name);
          if (glyph) this.glyphs.set(`${set}:${name}`, glyph);
        }
      }
    });
  }
}

export const icons = new IconCatalog();
