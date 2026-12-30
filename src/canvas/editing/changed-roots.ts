import type { Editor } from "../../core/editing/state.ts";

/** The root layers a set of layers lives in; only those are drawn again while they change. */
export function rootsOf(editor: Editor, ids: readonly string[]): Set<string> {
  const entries = editor.layout();
  return new Set(
    ids.map((id) => {
      let entry = entries.get(id);
      while (entry?.parentId) entry = entries.get(entry.parentId);
      return entry?.node.id ?? id;
    }),
  );
}
