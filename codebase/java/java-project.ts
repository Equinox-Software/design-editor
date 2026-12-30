// Finds the Java sources and resource bundles of a codebase and lists its
// pages. Files are read when a class is needed, so a large repository costs
// no more than the pages that are looked at.

import { naturalSize } from "./draw/measure.ts";
import { parseJava } from "./parse/parser.ts";
import type { JavaFile } from "./parse/syntax.ts";
import { simpleName } from "./run/classes.ts";
import { JavaUi } from "./run/java-ui.ts";
import type { JavaSources } from "./run/sources.ts";
import type { SourceFiles } from "../source-files.ts";
import { PHONE, type PageResult, type ScreenSize } from "./widgets.ts";
import { mergeMessageFiles } from "../../src/core/format/i18n.ts";

export interface JavaPage {
  /** Fully qualified class name. */
  id: string;
  name: string;
  /** Path of the source file, relative to the codebase. */
  file: string;
}

const LANGUAGE_SUFFIX = /_([a-z]{2})(?:_[A-Z]{2})?(?=\.properties$|$)/;

/** The path of a source below its root folder, e.g. "com/acme/Page" for "app/src/main/java/com/acme/Page.java". */
const classPath = (file: string): string => {
  // A package may itself have a folder named like a root, so the start of a domain name decides first.
  const marker =
    file.match(/(?:^|\/)(?:java|src|resources)\/(?=(?:com|org|net|io|eu|de|at|ch|fr|nl|it|es|pl|uk|dev|app|info|biz|gov|edu)\/)/) ??
    file.match(/(?:^|\/)(?:java|src|resources)\/(?!.*\/(?:java|src|resources)\/)/);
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
  /** The file of each class. */
  private readonly classes = new Map<string, string>();
  private readonly bundles = new Map<string, string[]>();
  private readonly parsed = new Map<string, JavaFile | null>();

  /** `candidates` are the files that may hold a page, see PAGE_CLASS. */
  constructor(
    private readonly files: SourceFiles,
    private readonly candidates: string[],
    readonly language = "en",
    readonly pictureSize: JavaSources["pictureSize"] = () => null,
  ) {
    for (const path of files.paths) {
      if (!/\.(java|properties)$/.test(path)) continue;
      const name = classPath(path).replaceAll("/", ".");
      if (path.endsWith(".java")) {
        this.classes.set(name, path);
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
    return this.classes.get(name);
  }

  load(name: string): JavaFile | null {
    let file = this.parsed.get(name);
    if (file === undefined) {
      const path = this.classes.get(name);
      try {
        file = path ? parseJava(this.files.text(path)) : null;
      } catch {
        file = null;
      }
      this.parsed.set(name, file);
    }
    return file;
  }

  messages(bundle: string): Record<string, string> | null {
    const paths = this.bundles.get(bundle);
    return paths ? mergeMessageFiles(paths, this.language, (path) => this.files.text(path)) : null;
  }

  private registered: Map<string, string> | null = null;
  pageOf(constant: string): string | null {
    if (!this.registered) {
      this.registered = new Map();
      for (const path of this.classes.values()) {
        if (/Activator\.java$/.test(path)) for (const [id, page] of registeredPages(this.files.text(path))) this.registered.set(id, page);
      }
    }
    return this.registered.get(constant) ?? null;
  }

  pages(): JavaPage[] {
    const wanted = new Set(this.candidates);
    const pages: JavaPage[] = [];
    for (const [id, file] of this.classes) {
      if (wanted.has(file) && this.uiFor(PHONE).isPage(id)) pages.push({ id, name: simpleName(id), file });
    }
    return pages.sort((a, b) => a.id.localeCompare(b.id));
  }

  render(id: string, screen: ScreenSize = PHONE): PageResult {
    return this.uiFor(screen).build(id);
  }
}
