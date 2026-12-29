// Finds the screens of a React app: which files render one, under which name, and
// which component library they are built with.

import { classifyValue, type JsxChild, type JsxValue } from "./jsx-tree.ts";
import { findJsxComponents } from "./jsx-components.ts";
import { paramValues } from "./values.ts";

export type SourceFramework = "mui" | "daisyui" | "base";

export interface ReactScreen {
  id: string;
  name: string;
  module: string;
  kind: "react";
  file: string;
  tree: JsxChild[];
  values: Record<string, JsxValue>;
  framework: SourceFramework;
}

const REACT_FILE = /\.(tsx|jsx)$/i;
const SKIPPED_REACT_FILE = /\.(test|spec|stories|story)\.(tsx|jsx)$/i;
const SPECIAL_REACT_FILE = /(^|\/)_(app|document|error)\.(tsx|jsx)$/i;
const PLAIN_FOLDERS = new Set(["src", "app", "pages", "components", "features", "views", "modules", "ui", "web", "client", "frontend"]);

function titleCase(text: string): string {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_.]+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function folderOf(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

function fileOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function reactModule(file: string): string {
  const parts = folderOf(file).split("/").filter(Boolean);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    if (!PLAIN_FOLDERS.has(part.toLowerCase()) && !part.startsWith("@") && !part.startsWith("(")) return titleCase(part);
  }
  return "Components";
}

function pascalCase(text: string): string {
  return text
    .replace(/[^A-Za-z0-9_$]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
}

export function detectSourceFramework(source: string): SourceFramework {
  if (/from\s+["']@mui\/|from\s+["']@material-ui\/|require\(\s*["']@mui\//.test(source)) return "mui";
  const classes = [...source.matchAll(/className\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*[`'"]([^`'"]*))/g)]
    .map((match) => match[1] ?? match[2] ?? match[3] ?? "")
    .join(" ");
  if (
    /\b(btn|card-body|navbar|hero|drawer|modal-box|alert-\w+|input-bordered|select-bordered|textarea-bordered|tab-active|stats|join-item|checkbox-primary|toggle-primary|radio-primary)\b/.test(
      classes,
    )
  )
    return "daisyui";
  if (/\b(btn|card|badge|alert|tabs|table)\b/.test(classes) && /\b(primary|secondary|base-100|base-200|base-300|neutral|ghost|outline|accent)\b/.test(classes))
    return "daisyui";
  return "base";
}

function constValues(body: string): Record<string, JsxValue> {
  const values: Record<string, JsxValue> = {};
  for (const match of body.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=([^;\n]+)/g)) {
    const raw = match[2].trim().replace(/\s+as\s+const$/, "");
    if (!raw || (raw.startsWith("(") && raw.includes("=>"))) continue;
    if (raw.includes("=>") || raw.startsWith("function")) continue;
    const value = classifyValue(raw);
    if (value.kind !== "raw" && value.kind !== "ident") values[match[1]] = value;
  }
  return values;
}

function findReactComponents(file: string, source: string, fallbackName: string): Array<{ name: string; tree: JsxChild[]; values: Record<string, JsxValue> }> {
  const found = findJsxComponents(source, fallbackName);
  if (found.length === 0) return [];
  const imported: Record<string, JsxValue> = {};
  for (const match of source.matchAll(/\bimport\s+([A-Za-z_$][\w$]*)\s+from\s*(['"])([^'"]+\.(?:png|jpe?g|gif|svg))\2/gi)) {
    imported[match[1]] = { kind: "string", value: match[3] };
  }
  const exported = found.filter((component) => component.exported);
  const chosen = exported.length > 0 ? exported : found;
  const used = new Map<string, number>();
  return chosen.map((component) => {
    const seen = used.get(component.name) ?? 0;
    used.set(component.name, seen + 1);
    const name = seen === 0 ? component.name : `${component.name}${seen + 1}`;
    return {
      name,
      tree: component.tree,
      values: { ...imported, ...constValues(component.body), ...paramValues(component.params) },
    };
  });
}

/** The React components a TSX/JSX file contributes to the screen list. */
export function findReactScreens(file: string, source: string): ReactScreen[] {
  if (!REACT_FILE.test(file) || SKIPPED_REACT_FILE.test(file) || SPECIAL_REACT_FILE.test(file) || file.endsWith(".d.ts")) return [];
  if (!/<[A-Za-z>]/.test(source)) return [];
  const framework = detectSourceFramework(source);
  const module = reactModule(file);
  const stem = fileOf(file).replace(REACT_FILE, "");
  const fallbackName = stem.toLowerCase() === "index" ? `${module}Page` : pascalCase(stem);
  return findReactComponents(file, source, fallbackName).map((component) => ({
    id: `${file}#${component.name}`,
    name: component.name,
    module,
    kind: "react" as const,
    file,
    tree: component.tree,
    values: component.values,
    framework,
  }));
}
