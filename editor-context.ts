// What the editor shows right now, kept in a small file beside the projects,
// so that an MCP server in another process can tell an agent about it.

import { mkdir } from "node:fs/promises";
import { join } from "node:path";

export interface EditorContext {
  file: { project: string; path: string } | null;
  /** The file on disk is older than what the editor shows. */
  isDirty: boolean;
  /** Layers by their index in the tree, such as "0.2.1". */
  selection: string[];
  tags: string[];
  updatedAt: string;
}

const CONTEXT_FILE = ".slate-editor.json";

export async function writeEditorContext(root: string, context: EditorContext): Promise<void> {
  await mkdir(root, { recursive: true });
  await Bun.write(join(root, CONTEXT_FILE), `${JSON.stringify(context, null, 2)}\n`);
}

export async function readEditorContext(root: string): Promise<EditorContext | null> {
  try {
    return (await Bun.file(join(root, CONTEXT_FILE)).json()) as EditorContext;
  } catch {
    return null;
  }
}
