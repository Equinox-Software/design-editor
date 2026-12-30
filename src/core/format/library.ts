// Resolves `use "..."` directives: shared design-system files contribute
// tokens, reusable component masters and pictures. Pure data + injected file
// reader, so it works on the project API and in tests.

import type { DesignDoc, DesignNode, LibraryData } from "../design/model.ts";
import { walkNodes } from "../design/model.ts";
import { parseDesign } from "./parse.ts";

export type LibraryRead = (relativePath: string) => Promise<string | null>;

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Resolves a relative library path against the file that uses it, inside the project. */
export function resolveLibraryPath(fromFile: string, spec: string): string | null {
  const clean = spec.trim().replaceAll("\\", "/");
  if (!clean || clean.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(clean)) return null;
  const base = fromFile.includes("/") ? fromFile.slice(0, fromFile.lastIndexOf("/") + 1) : "";
  const parts: string[] = [];
  for (const part of `${base}${clean}`.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.length > 0 ? parts.join("/") : null;
}

function emptyLibrary(): LibraryData {
  return { tokens: {}, masters: [], images: {}, errors: [], files: [] };
}

function mastersIn(doc: DesignDoc): Map<string, DesignNode> {
  const masters = new Map<string, DesignNode>();
  for (const master of doc.library?.masters ?? []) if (master.master) masters.set(master.master, master);
  walkNodes(doc.root, (node) => {
    if (node.master) masters.set(node.master, node);
  });
  return masters;
}

async function loadLibrary(path: string, read: LibraryRead, stack: Set<string>, errors: string[]): Promise<LibraryData> {
  if (stack.has(path)) {
    errors.push(`Library "${path}" uses itself recursively`);
    return emptyLibrary();
  }
  let source: string | null;
  try {
    source = await read(path);
  } catch (cause) {
    errors.push(`Could not read library "${path}": ${messageOf(cause)}`);
    return emptyLibrary();
  }
  if (source === null) {
    errors.push(`Library "${path}" was not found`);
    return emptyLibrary();
  }
  let probe: DesignDoc;
  try {
    probe = parseDesign(source);
  } catch (cause) {
    errors.push(`Library "${path}" is not a valid design: ${messageOf(cause)}`);
    return emptyLibrary();
  }
  stack.add(path);
  const nested = await mergeUses(path, probe.uses ?? [], read, stack, errors);
  let own: DesignDoc;
  try {
    own = parseDesign(source, { library: nested });
  } catch (cause) {
    stack.delete(path);
    errors.push(`Library "${path}" is not a valid design: ${messageOf(cause)}`);
    return emptyLibrary();
  }
  stack.delete(path);
  const masters = mastersIn(own);
  return {
    tokens: { ...nested.tokens, ...own.tokens },
    masters: [...masters.values()],
    images: { ...nested.images, ...(own.images ?? {}) },
    errors: [],
    files: [...new Set([...nested.files, path])],
  };
}

async function mergeUses(fromPath: string, uses: string[], read: LibraryRead, stack: Set<string>, errors: string[]): Promise<LibraryData> {
  const tokens: Record<string, string> = {};
  const masters = new Map<string, DesignNode>();
  const images: Record<string, string> = {};
  const files = new Set<string>();
  for (const use of uses) {
    const relative = resolveLibraryPath(fromPath, use);
    if (!relative) {
      errors.push(`use "${use}" in "${fromPath}" must point inside the project`);
      continue;
    }
    const data = await loadLibrary(relative, read, stack, errors);
    Object.assign(tokens, data.tokens);
    for (const master of data.masters) if (master.master) masters.set(master.master, master);
    Object.assign(images, data.images);
    for (const file of data.files) files.add(file);
  }
  return { tokens, masters: [...masters.values()], images, errors: [], files: [...files] };
}

/**
 * Parses a design file and resolves its `use "..."` libraries through `read`.
 * Missing or broken libraries never throw: they become readable warnings on
 * `doc.library.errors` while the rest of the design stays usable.
 */
export async function parseWithLibraries(source: string, filePath: string | null, read: LibraryRead): Promise<DesignDoc> {
  const probe = parseDesign(source);
  const uses = probe.uses ?? [];
  if (uses.length === 0) return probe;
  if (!filePath) {
    const library: LibraryData = {
      tokens: {},
      masters: [],
      images: {},
      errors: uses.map((use) => `use "${use}" needs an open project file`),
      files: [],
    };
    return parseDesign(source, { library });
  }
  const errors: string[] = [];
  const merged = await mergeUses(filePath, uses, read, new Set([filePath]), errors);
  const library: LibraryData = { ...merged, errors };
  return parseDesign(source, { library });
}
