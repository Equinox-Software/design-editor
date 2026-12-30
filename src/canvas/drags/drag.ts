// What dragging means depends on where it starts: a layer, a handle, empty
// canvas. Each kind is an object that follows the pointer until it is let go.

import type { Editor } from "../../core/editing/state.ts";
import type { PointerPlace } from "../coordinates.ts";

export type DragKeys = Pick<PointerEvent, "shiftKey" | "altKey" | "ctrlKey" | "metaKey">;

export interface Drag {
  move(at: PointerPlace, keys: DragKeys): void;
  /** The pointer was released. */
  end(): void;
  /** Escape was pressed, or a second finger came down. */
  cancel(): void;
}

/** The root layers a set of layers lives in; only those are drawn again during a drag. */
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
