// The screens of a connected codebase: Java pages, JSONForms forms and React
// components, found and drawn in place. Nothing is copied from the codebase or
// written to it.

import { readdir } from "node:fs/promises";
import { closeSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import { drawForm } from "../src/core/jsonforms/form-layout.ts";
import { drawReactScreen } from "./react/draw/screen.ts";
import { findReactScreens, type ReactScreen } from "./react/find.ts";
import { parseUiSchema } from "../src/core/jsonforms/bundle.ts";
import { createDoc, type DesignDoc, type DesignNode } from "../src/core/design/model.ts";
import { JavaProject, PAGE_CLASS } from "./java/java-project.ts";
import { isMessageFile, mergeMessageFiles, messagesLanguage, type Messages } from "../src/core/format/i18n.ts";
import { PHONE, type Picture, type ScreenSize } from "./java/widgets.ts";
import { drawPage } from "./java/draw/draw-page.ts";
import { type AppLook, DEFAULT_LOOK, type StoredPicture } from "./java/draw/shapes.ts";

export interface CodeScreen {
  /** Stable within the codebase: class name, ui schema path, or file#Component. */
  id: string;
  name: string;
  module: string;
  kind: "page" | "form" | "react";
  /** Path of the source file, relative to the codebase. */
  file: string;
}

export interface CodeScreens {
  screens: CodeScreen[];
  /** Languages the texts exist in, besides the default ones. */
  languages: string[];
}

const SKIPPED = /(^|\/)(node_modules|build|target|dist|coverage|out|bin|\.[^/]+|tests?|__tests__|src\/test)\//;
const SKIPPED_REACT_FILE = /\.(test|spec|stories|story)\.(tsx|jsx)$/i;
const UI_SCHEMA = /(ui[-_]?schema|\.ui)\.json$/i;

async function run(root: string, args: string[]): Promise<string | null> {
  const proc = Bun.spawn(["git", "--no-optional-locks", ...args], { cwd: root, env: process.env, stdout: "pipe", stderr: "ignore", windowsHide: true });
  const [text, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  // `git grep` ends with 1 when nothing matches.
  return code === 0 || (code === 1 && args[0] === "grep") ? text : null;
}

const lines = (text: string): string[] => text.split("\0").filter(Boolean);

interface Listing {
  /** Java, resource bundle, JSON and picture files, and the colors of Android themes. */
  paths: string[];
  /** Java files that may hold a page. */
  candidates: string[];
  /** The code adds entries to the menu of the whole app. */
  hasMenu: boolean;
}

const PATTERNS = ["*.java", "*.properties", "*.json", "*.tsx", "*.jsx", "*.png", "*.jpg", "*.jpeg", "*.gif", "*.svg", "*/values/colors.xml"];
const WANTED = /\.(java|properties|json|tsx|jsx|png|jpe?g|gif|svg)$|(^|\/)values\/colors\.xml$/;
const MENU_ENTRY = /getUIConfiguration\(\)\.addActionConfiguration/;

async function withPages(root: string, paths: string[]): Promise<Pick<Listing, "candidates" | "hasMenu">> {
  const java = paths.filter((path) => path.endsWith(".java") && !SKIPPED.test(path));
  const texts = await Promise.all(java.map((path) => Bun.file(join(root, path)).text()));
  return { candidates: java.filter((_path, index) => PAGE_CLASS.test(texts[index])), hasMenu: texts.some((text) => MENU_ENTRY.test(text)) };
}

/** What git knows needs no walk over the disk; only files it does not track are read here. */
async function listFromGit(root: string): Promise<Listing | null> {
  const [tracked, others, found, menu] = await Promise.all([
    run(root, ["ls-files", "-z", "-c", "--", ...PATTERNS]),
    run(root, ["ls-files", "-z", "-o", "--exclude-standard", "--", ...PATTERNS]),
    run(root, ["grep", "-lzE", "extends[[:space:]]+[A-Za-z0-9_]*(Page|Popup|Dialog|Shell)([^A-Za-z0-9_]|$)", "--", "*.java"]),
    run(root, ["grep", "-lzE", MENU_ENTRY.source, "--", "*.java"]),
  ]);
  if (!tracked || others === null || found === null) return null;
  const added = lines(others);
  const more = await withPages(root, added);
  return { paths: [...new Set([...lines(tracked), ...added])], candidates: [...lines(found), ...more.candidates], hasMenu: Boolean(menu) || more.hasMenu };
}

/** Every wanted file below a folder, without entering folders like node_modules. */
async function walk(root: string, folder = ""): Promise<string[]> {
  const entries = await readdir(join(root, folder), { withFileTypes: true }).catch(() => []);
  const found = await Promise.all(
    entries.map(async (entry) => {
      const path = `${folder}${entry.name}`;
      if (entry.isDirectory()) return SKIPPED.test(`${path}/`) ? [] : walk(root, `${path}/`);
      return entry.isFile() && WANTED.test(path) ? [path] : [];
    }),
  );
  return found.flat();
}

async function listFiles(root: string): Promise<Listing> {
  let listing = await listFromGit(root).catch(() => null);
  if (!listing) {
    const paths = await walk(root);
    listing = { paths, ...(await withPages(root, paths)) };
  }
  return { ...listing, paths: listing.paths.filter((path) => !SKIPPED.test(path) && !SKIPPED_REACT_FILE.test(path)) };
}

const folderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf("/")));
const fileOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

/** The data schema of a ui schema: same folder, the name that shares most with it. */
export function schemaFor(uiSchema: string, paths: string[]): string | null {
  const folder = folderOf(uiSchema);
  const others = paths.filter((path) => folderOf(path) === folder && /schema\.json$/i.test(path) && !UI_SCHEMA.test(path));
  const stem = fileOf(uiSchema)
    .replace(UI_SCHEMA, "")
    .replace(/[-_.]$/, "");
  const nameOf = (path: string): string =>
    fileOf(path)
      .replace(/[-_.]?schema\.json$/i, "")
      .toLowerCase();
  // "customerEdit" -> customerEdit, customer
  const words = stem.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[\s_-]+/);
  for (let count = words.length; count > 0; count -= 1) {
    const wanted = words.slice(0, count).join("").toLowerCase();
    const match = others.find((path) => nameOf(path).replace(/[-_]/g, "") === wanted);
    if (match) return match;
  }
  return null;
}

const titleCase = (text: string): string =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_.]+/g, " ")
    .trim()
    .replace(/^./, (first) => first.toUpperCase());

/** Folders every project has, which say nothing about a form. */
const PLAIN_FOLDERS = new Set(["src", "main", "resources", "static", "public", "assets", "schemas", "schema", "forms"]);

/** Folders every form of a codebase shares say nothing about the form. */
function commonFolder(paths: string[]): string {
  const [first = "", ...rest] = paths.map((path) => folderOf(path).split("/"));
  let count = 0;
  while (count < first.length && rest.every((parts) => parts[count] === (first as unknown as string[])[count])) count += 1;
  return (first as unknown as string[]).slice(0, count).join("/");
}

interface Form extends CodeScreen {
  schema: string | null;
}

function findForms(paths: string[]): Form[] {
  const found = paths.filter((path) => UI_SCHEMA.test(path));
  const json = paths.filter((path) => path.endsWith(".json"));
  const shared = found.length > 1 ? commonFolder(found) : "";
  return found.map((file) => {
    const below = folderOf(file)
      .slice(shared.length)
      .split("/")
      .filter((part) => part && !PLAIN_FOLDERS.has(part.toLowerCase()));
    const stem = titleCase(fileOf(file).replace(UI_SCHEMA, ""));
    const module = titleCase(below[0] ?? (shared.split("/").pop() || "Forms"));
    return { id: file, name: [...below.map(titleCase), stem].filter(Boolean).join(" "), module, kind: "form", file, schema: schemaFor(file, json) };
  });
}

/** "com.acme.shop.sales.ui.OrderPage" -> the part of the package that differs between pages. */
function pageModules(ids: string[]): Map<string, string> {
  const packages = ids.map((id) => id.split(".").slice(0, -1));
  let shared = 0;
  while (packages.length > 0 && packages.every((parts) => parts.length > shared + 1 && parts[shared] === packages[0][shared])) shared += 1;
  return new Map(ids.map((id, index) => [id, titleCase(packages[index][shared] ?? packages[index].at(-1) ?? "Pages")]));
}

export class Codebase {
  private constructor(
    private readonly root: string,
    private readonly paths: string[],
    private readonly java: JavaProject,
    private readonly forms: Form[],
    private readonly pages: CodeScreen[],
    private readonly react: ReactScreen[],
    private readonly language: string,
    private readonly hasMenu: boolean,
  ) {}

  private readonly read = new Map<string, number>();

  static async open(root: string, language: string): Promise<Codebase> {
    const { paths, candidates, hasMenu } = await listFiles(root);
    const sources = paths.filter((path) => /\.(java|properties)$/.test(path));
    const java: JavaProject = new JavaProject(root, sources, candidates, language, (path, loader) => {
      const file = findPicture(paths, path, java.fileOf(loader));
      return file ? pngSize(join(root, file)) : null;
    });
    const pages = java.pages();
    const modules = pageModules(pages.map((page) => page.id));
    const count = (names: string[], name: string): number => names.filter((entry) => entry === name).length;
    const names = pages.map((page) => page.name);
    const named = pages.map(({ id, name }) => (count(names, name) > 1 ? `${name} (${modules.get(id)!})` : name));
    const screens = pages.map(({ id, name, file }, index): CodeScreen => {
      const folder = titleCase(id.split(".").at(-2) ?? "");
      return {
        id,
        name: count(named, named[index]) > 1 ? `${name} (${modules.get(id)!} ${folder})` : named[index],
        module: modules.get(id)!,
        kind: "page",
        file,
      };
    });
    const reactFiles = paths.filter((path) => /\.(tsx|jsx)$/i.test(path));
    const reactSources = await Promise.all(
      reactFiles.map(async (file) => {
        const full = join(root, file);
        return { file, time: statSync(full).mtimeMs, source: await Bun.file(full).text() };
      }),
    );
    const react = reactSources.flatMap(({ file, source }) => findReactScreens(file, source));
    const codebase = new Codebase(root, paths, java, findForms(paths), screens, react, language, hasMenu);
    for (const { file, time } of reactSources) codebase.read.set(file, time);
    return codebase;
  }

  isStale(): boolean {
    for (const [path, time] of this.read) if (statSync(join(this.root, path), { throwIfNoEntry: false })?.mtimeMs !== time) return true;
    return this.java.isStale();
  }

  list(): CodeScreens {
    const languages = new Set<string>();
    for (const path of this.paths) {
      if (!path.endsWith(".properties") && !isMessageFile(path)) continue;
      const language = messagesLanguage(path);
      if (language) languages.add(language);
    }
    const forms = this.forms.map(({ schema: _schema, ...screen }) => screen);
    const react = this.react.map(({ tree: _tree, values: _values, framework: _framework, ...screen }) => screen);
    const order = (a: CodeScreen, b: CodeScreen): number => a.module.localeCompare(b.module) || a.name.localeCompare(b.name);
    return { screens: [...this.pages, ...forms, ...react].sort(order), languages: [...languages].sort() };
  }

  /** Colors of the app's own Android theme, by name. */
  private themeColors(): Record<string, string> {
    const colors: Record<string, string> = {};
    for (const path of this.paths) {
      if (!path.endsWith("/values/colors.xml")) continue;
      for (const [, name, value] of this.text(path).matchAll(/<color\s+name="(\w+)">\s*(#[0-9a-fA-F]{6})\s*</g)) colors[name] ??= value.toUpperCase();
    }
    return colors;
  }

  private look(screen: ScreenSize, images: Record<string, string>): AppLook {
    const pages = new Map(this.pages.map((page) => [page.id.slice(page.id.lastIndexOf(".") + 1), page.name]));
    const { toolbarColor: bar = DEFAULT_LOOK.bar, colorPrimary: button = DEFAULT_LOOK.button } = this.themeColors();
    const known = new Map<string, StoredPicture | null>();
    const picture = ({ file }: Picture): StoredPicture | null => {
      if (!file) return null;
      const key = `${file.loader}\n${file.path}`;
      let stored = known.get(key);
      if (stored === undefined) known.set(key, (stored = this.storePicture(file.path, file.loader, images)));
      return stored;
    };
    return { pages, bar, button, hasMenu: this.hasMenu, screen, picture };
  }

  private storePicture(path: string, loader: string, images: Record<string, string>): StoredPicture | null {
    const best = findPicture(this.paths, path, this.java.fileOf(loader) ?? loader);
    if (!best) return null;
    const bytes = readFileSync(join(this.root, best));
    if (bytes.length > MAX_PICTURE) return null;
    this.read.set(best, statSync(join(this.root, best)).mtimeMs);
    const type = best.slice(best.lastIndexOf(".") + 1).toLowerCase();
    const url = `data:image/${type === "jpg" ? "jpeg" : type === "svg" ? "svg+xml" : type};base64,${bytes.toString("base64")}`;
    let name = fileOf(best);
    for (let count = 2; images[name] !== undefined && images[name] !== url; count += 1) name = fileOf(best).replace(/(?=\.\w+$)/, `-${count}`);
    images[name] = url;
    return { name };
  }

  private text(path: string): string {
    const file = join(this.root, path);
    this.read.set(path, statSync(file).mtimeMs);
    return readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  }

  /** Texts for a form: every catalog in a messages folder, those closest to the form last. */
  private messagesFor(file: string): Record<string, string> {
    const bundles = this.paths.filter(isMessageFile);
    const folders = [...new Set(bundles.map(folderOf))].sort((a, b) => sharedFolders(a, file) - sharedFolders(b, file));
    return Object.assign(
      {},
      ...folders.map((folder) =>
        mergeMessageFiles(
          bundles.filter((path) => folderOf(path) === folder),
          this.language,
          (path) => this.text(path),
        ),
      ),
    ) as Messages;
  }

  /** Draws screens as a design; the ones that cannot be drawn are named instead. */
  async draw(ids: string[], name: string, size: ScreenSize = PHONE): Promise<{ doc: DesignDoc; failed: Array<{ name: string; reason: string }> }> {
    const doc = createDoc(name);
    const failed: Array<{ name: string; reason: string }> = [];
    const messages: Record<string, string> = {};
    const images: Record<string, string> = {};
    const look = this.look(size, images);
    const all = new Map<string, CodeScreen | Form>([...this.pages, ...this.forms, ...this.react].map((screen) => [screen.id, screen]));
    for (const id of ids) {
      const screen = all.get(id);
      if (!screen) {
        failed.push({ name: id, reason: "not in the codebase" });
        continue;
      }
      try {
        const node =
          screen.kind === "page"
            ? drawPage(this.java.render(id, size), screen.name, look)
            : screen.kind === "form"
              ? this.drawForm(screen as Form, messages)
              : drawReactScreen(screen as ReactScreen, this.messagesFor(screen.file), size, (src) => this.reactPicture(src, screen.file, images));
        node.source = id;
        doc.root.push(node);
      } catch (error) {
        failed.push({ name: screen.name, reason: error instanceof Error ? error.message : String(error) });
      }
      // Drawing is plain computation; other requests get their turn in between.
      await Bun.sleep(0);
    }
    arrangeScreens(doc.root);
    if (Object.keys(messages).length > 0) doc.jsonforms = { messages };
    if (Object.keys(images).length > 0) doc.images = images;
    return { doc, failed };
  }

  private drawForm(form: Form, used: Record<string, string>): DesignNode {
    const uiSchema = parseUiSchema(this.text(form.file));
    const dataSchema = form.schema ? (JSON.parse(this.text(form.schema)) as unknown) : undefined;
    const messages = this.messagesFor(form.file);
    const node = drawForm(form.name, uiSchema, { dataSchema, messages });
    for (const [, key] of JSON.stringify([uiSchema, dataSchema]).matchAll(/\$\{([^}]+)\}/g)) if (messages[key] !== undefined) used[key] = messages[key];
    return node;
  }

  /** Stores a picture a React component names, relative to its source file or below the codebase root. */
  private reactPicture(source: string, file: string, images: Record<string, string>): string | null {
    if (!source || /^(?:data:|https?:|blob:)/i.test(source)) return null;
    if (!/\.(png|jpe?g|gif|svg)$/i.test(source)) return null;
    const parts = folderOf(file).split("/").filter(Boolean);
    const raw = source.replace(/^\/+/, "");
    if (!source.startsWith("/")) {
      for (const segment of raw.split("/")) {
        if (segment === "." || segment === "") continue;
        if (segment === "..") parts.pop();
        else parts.push(segment);
      }
    } else parts.splice(0, parts.length, ...raw.split("/").filter(Boolean));
    const normalized = parts.join("/");
    const best = this.paths.includes(normalized) ? normalized : findPicture(this.paths, normalized, file);
    if (!best) return null;
    try {
      return this.storePicture(best, file, images)?.name ?? null;
    } catch {
      return null;
    }
  }
}

/** Larger pictures would make every save of the design slow. */
const MAX_PICTURE = 400_000;

/** Finds a picture the way a class loader would: in the module of the class first. */
function findPicture(paths: string[], path: string, source = ""): string | undefined {
  const wanted = `/${path.replace(/^\/+/, "")}`;
  const found = paths.filter((entry) => `/${entry}`.endsWith(wanted));
  return found.sort((a, b) => sharedFolders(b, source) - sharedFolders(a, source) || a.length - b.length)[0];
}

const PNG_SIGNATURE = 0x89504e47;

/** Width and height are at a fixed place in the header of a PNG. */
function pngSize(path: string): { w: number; h: number } | null {
  if (!path.toLowerCase().endsWith(".png")) return null;
  const header = Buffer.alloc(24);
  const file = openSync(path, "r");
  try {
    if (readSync(file, header, 0, 24, 0) < 24 || header.readUInt32BE(0) !== PNG_SIGNATURE) return null;
  } finally {
    closeSync(file);
  }
  return { w: header.readUInt32BE(16), h: header.readUInt32BE(20) };
}

/** How many folders two paths have in common from the top. */
function sharedFolders(a: string, b: string): number {
  const [left, right] = [a.split("/"), b.split("/")];
  let count = 0;
  while (count < left.length - 1 && left[count] === right[count]) count += 1;
  return count;
}

const SCREEN_GAP = 80;
const SHEET_ASPECT = 1.6;

/** Places screens in rows, each as tall as its tallest screen, on a sheet about as wide as a window. */
export function arrangeScreens(screens: DesignNode[]): void {
  const area = screens.reduce((sum, screen) => sum + (screen.w + SCREEN_GAP) * (screen.h + SCREEN_GAP), 0);
  const rowWidth = Math.sqrt(area * SHEET_ASPECT);
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  for (const screen of screens) {
    if (x > 0 && x + screen.w > rowWidth) {
      x = 0;
      y += rowHeight + SCREEN_GAP;
      rowHeight = 0;
    }
    screen.x = x;
    screen.y = y;
    x += screen.w + SCREEN_GAP;
    rowHeight = Math.max(rowHeight, screen.h);
  }
}

const opened = new Map<string, { codebase: Promise<Codebase>; at: number }>();
const LIST_AGE = 60_000;

/** The scanned codebase, kept until one of its files changes; new files are noticed after a minute or on demand. */
export async function openCodebase(root: string, language: string, isFresh = false): Promise<Codebase> {
  const key = `${root}\n${language}`;
  const known = opened.get(key);
  if (known && !isFresh && Date.now() - known.at < LIST_AGE) {
    const codebase = await known.codebase;
    if (!codebase.isStale()) return codebase;
  }
  const codebase = Codebase.open(root, language);
  opened.set(key, { codebase, at: Date.now() });
  codebase.catch(() => opened.delete(key));
  // Sources of many repositories would add up in a server that runs for days.
  if (opened.size > 4) opened.delete(opened.keys().next().value!);
  return codebase;
}
