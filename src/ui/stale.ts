// Rebuilding a panel is expensive for large designs. Each one remembers what
// it was last drawn for, and skips identical work.

import type { Editor } from "../core/editing/state.ts";

function memory(): (container: HTMLElement, key: string, editor?: Editor) => boolean {
  const drawn = new WeakMap<HTMLElement, { key: string; editor?: Editor }>();
  return (container, key, editor) => {
    const last = drawn.get(container);
    if (last?.key === key && last.editor === editor) return false;
    drawn.set(container, { key, editor });
    return true;
  };
}

export const stale = memory();

/** Asked after `stale`, with what the panel shows: most changes of a design leave that as it is. */
export const staleContent = memory();

export function selectionKey(editor: Editor): string {
  return editor.selectedIds().join(",");
}
