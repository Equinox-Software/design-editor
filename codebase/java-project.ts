// Finds the Java sources and resource bundles of a codebase and lists its
// pages. Files are read when a class is needed, so a large repository costs
// no more than the pages that are looked at.

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseJava, type JavaFile } from "./java.ts";
import { JavaUi, PHONE, type JavaSources, type PageResult, type ScreenSize } from "./java-ui.ts";
import { naturalSize } from "./swt-layout.ts";

export interface JavaPage {
  /** Fully qualified class name. */
  id: string;
  name: string;
  /** Path of the source file, relative to the codebase. */
  file: string;
}

/** `key = value` lines with \uXXXX escapes and continuation lines. */
export function parseProperties(source: string): Record<string, string> {
  const texts: Record<string, string> = {};
  for (const line of source.replace(/\\\r?\n\s*/g, "").split(/\r?\n/)) {
    const match = line.match(/^\s*([^#!\s=:][^=:\s]*)\s*[=:]?\s*(.*)$/);
    if (match) texts[match[1]] = match[2].replace(/\\u([0-9a-fA-F]{4})/g, (_all, code: string) => String.fromCharCode(parseInt(code, 16))).replace(/\\n/g, "\n").replace(/\\(.)/g, "$1");
  }
  return texts;
}

const LANGUAGE_SUFFIX = /_([a-z]{2})(?:_[A-Z]{2})?(?=\.properties$|$)/;

/** The language of a resource bundle file; null for the default one. */
export const bundleLanguage = (path: string): string | null => path.match(LANGUAGE_SUFFIX)?.[1] ?? null;

/** Texts of the default bundle with those of the language on top. */
export function mergeBundles(paths: string[], language: string, read: (path: string) => string): Record<string, string> {
  const texts: Record<string, string> = {};
  const wanted = paths.filter((path) => [null, language].includes(bundleLanguage(path)));
  for (const path of wanted.sort((a, b) => Number(bundleLanguage(a) !== null) - Number(bundleLanguage(b) !== null))) Object.assign(texts, parseProperties(read(path)));
  return texts;
}

/** The path of a source below its root folder, e.g. "com/acme/Page" for "app/src/main/java/com/acme/Page.java". */
const classPath = (file: string): string => {
  // A package may itself have a folder named like a root, so the start of a domain name decides first.
  const marker = file.match(/(?:^|\/)(?:java|src|resources)\/(?=(?:com|org|net|io|eu|de|at|ch|fr|nl|it|es|pl|uk|dev|app|info|biz|gov|edu)\/)/) ?? file.match(/(?:^|\/)(?:java|src|resources)\/(?!.*\/(?:java|src|resources)\/)/);
  return (marker ? file.slice(marker.index! + marker[0].length) : file).replace(/\.(java|properties)$/, "");
};

/** The pages a bundle activator registers under a constant, directly or through a method of its own. */
export function registeredPages(source: string): Map<string, string> {
  const pages = new Map<string, string>();
  for (const [, page, id] of source.matchAll(/PageConfiguration\w*\(\s*(\w+)\.class\s*,\s*(?:\w+\.)*([A-Z][A-Z0-9_]+)\s*\)/g)) pages.set(id, page);
  for (const [, id, page] of source.matchAll(/new\s+PageConfiguration\(\s*(?:\w+\.)*([A-Z][A-Z0-9_]+)\s*,\s*(\w+)\.class/g)) pages.set(id, page);
  for (const [, method, id] of source.matchAll(/(\w+)\([^(){}]*\)\s*\{\s*return\s+new\s+PageConfiguration\(\s*(?:\w+\.)*([A-Z][A-Z0-9_]+)\s*,\s*\w+\s*\)/g)) {
    const page = source.match(new RegExp(`\\b${method}\\(\\s*(\\w+)\\.class\\s*\\)`))?.[1];
    if (page) pages.set(id, page);
  }
  return pages;
}

export const PAGE_CLASS = /\bextends\s+\w*(Page|Popup|Dialog|Shell)\b/;

export class JavaProject implements JavaSources {
  private readonly files = new Map<string, string>();
  private readonly bundles = new Map<string, string[]>();
  private readonly parsed = new Map<string, JavaFile | null>();
  /** When each file that was read had last changed. */
  private readonly seen = new Map<string, number>();

  /** `candidates` are the files that may hold a page, see PAGE_CLASS. */
  constructor(
    private readonly root: string,
    paths: string[],
    private readonly candidates: string[],
    readonly language = "en",
    readonly pictureSize: JavaSources["pictureSize"] = () => null,
  ) {
    for (const path of paths) {
      const name = classPath(path).replaceAll("/", ".");
      if (path.endsWith(".java")) {
        this.files.set(name, path);
      } else {
        const base = name.replace(LANGUAGE_SUFFIX, "");
        this.bundles.set(base, [...(this.bundles.get(base) ?? []), path]);
      }
    }
  }

  /** Class declarations are the same for every screen size, field values are not. */
  private readonly interpreters = new Map<string, JavaUi>();
  private uiFor(screen: ScreenSize): JavaUi {
    const key = `${screen.w}x${screen.h}`;
    let ui = this.interpreters.get(key);
    if (!ui) this.interpreters.set(key, (ui = new JavaUi(this, screen, (widget) => naturalSize(widget, screen.w))));
    return ui;
  }

  /** The path of the file that declares a class. */
  fileOf(name: string): string | undefined {
    return this.files.get(name);
  }

  private read(path: string): string {
    const file = join(this.root, path);
    this.seen.set(path, statSync(file).mtimeMs);
    return readFileSync(file, "utf8");
  }

  /** Whether a file this project was read from has changed since. */
  isStale(): boolean {
    for (const [path, time] of this.seen) if (statSync(join(this.root, path), { throwIfNoEntry: false })?.mtimeMs !== time) return true;
    return false;
  }

  load(name: string): JavaFile | null {
    let file = this.parsed.get(name);
    if (file === undefined) {
      const path = this.files.get(name);
      try {
        file = path ? parseJava(this.read(path)) : null;
      } catch {
        file = null;
      }
      this.parsed.set(name, file);
    }
    return file;
  }

  messages(bundle: string): Record<string, string> | null {
    const paths = this.bundles.get(bundle);
    return paths ? mergeBundles(paths, this.language, (path) => this.read(path)) : null;
  }

  private registered: Map<string, string> | null = null;
  pageOf(constant: string): string | null {
    if (!this.registered) {
      this.registered = new Map();
      for (const path of this.files.values()) {
        if (/Activator\.java$/.test(path)) for (const [id, page] of registeredPages(this.read(path))) this.registered.set(id, page);
      }
    }
    return this.registered.get(constant) ?? null;
  }

  pages(): JavaPage[] {
    const wanted = new Set(this.candidates);
    const pages: JavaPage[] = [];
    for (const [id, file] of this.files) {
      if (wanted.has(file) && this.uiFor(PHONE).isPage(id)) pages.push({ id, name: id.slice(id.lastIndexOf(".") + 1), file });
    }
    return pages.sort((a, b) => a.id.localeCompare(b.id));
  }

  render(id: string, screen: ScreenSize = PHONE): PageResult {
    return this.uiFor(screen).page(id);
  }
}
