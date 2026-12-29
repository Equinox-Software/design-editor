// Rebuilding a panel is expensive for large designs. Each one remembers the
// state it was last drawn for, and skips identical work.

import type { Editor } from "../core/state.ts";

const panelKeys = new WeakMap<HTMLElement, string>();

export function stale(container: HTMLElement, key: string): boolean {
  if (panelKeys.get(container) === key) return false;
  panelKeys.set(container, key);
  return true;
}

export function selectionKey(editor: Editor): string {
  return editor.selectedIds().join(",");
}

const owners = new WeakMap<HTMLElement, unknown>();

/** Like stale, but a reused container also has to belong to the same editor. */
export function staleFor(container: HTMLElement, owner: unknown, key: string): boolean {
  if (panelKeys.get(container) === key && owners.get(container) === owner) return false;
  panelKeys.set(container, key);
  owners.set(container, owner);
  return true;
}
