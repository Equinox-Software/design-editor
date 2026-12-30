// JSONForms forms: a ui schema with the data schema that belongs to it.

import type { CodeScreen } from "./code-screen.ts";
import { fileOf, folderOf, titleCase } from "./paths.ts";

const UI_SCHEMA = /(ui[-_]?schema|\.ui)\.json$/i;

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

/** Folders every project has, which say nothing about a form. */
const PLAIN_FOLDERS = new Set(["src", "main", "resources", "static", "public", "assets", "schemas", "schema", "forms"]);

/** Folders every form of a codebase shares say nothing about the form. */
function commonFolder(paths: string[]): string {
  const [first, ...rest] = paths.map((path) => folderOf(path).split("/"));
  let count = 0;
  while (count < first.length && rest.every((parts) => parts[count] === first[count])) count += 1;
  return first.slice(0, count).join("/");
}

export interface Form extends CodeScreen {
  schema: string | null;
}

export function findForms(paths: string[]): Form[] {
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
