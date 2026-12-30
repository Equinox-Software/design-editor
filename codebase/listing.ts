// Lists the files of a codebase that say something about its screens.

import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { PAGE_CLASS } from "./java/java-project.ts";

const SKIPPED = /(^|\/)(node_modules|build|target|dist|coverage|out|bin|\.[^/]+|tests?|__tests__|src\/test)\//;
const SKIPPED_REACT_FILE = /\.(test|spec|stories|story)\.(tsx|jsx)$/i;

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

async function listFromDisk(root: string): Promise<Listing> {
  const paths = await walk(root);
  return { paths, ...(await withPages(root, paths)) };
}

export async function listFiles(root: string): Promise<Listing> {
  const listing = (await listFromGit(root).catch(() => null)) ?? (await listFromDisk(root));
  return { ...listing, paths: listing.paths.filter((path) => !SKIPPED.test(path) && !SKIPPED_REACT_FILE.test(path)) };
}
