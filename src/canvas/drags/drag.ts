// What dragging means depends on where it starts: a layer, a handle, empty
// canvas. Each kind is an object that follows the pointer until it is let go.

import type { PointerPlace } from "../coordinates.ts";

export type DragKeys = Pick<PointerEvent, "shiftKey" | "altKey" | "ctrlKey" | "metaKey">;

export interface Drag {
  move(at: PointerPlace, keys: DragKeys): void;
  /** The pointer was released. */
  end(): void;
  /** Escape was pressed, or a second finger came down. */
  cancel(): void;
}
