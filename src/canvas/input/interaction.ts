// Everything people do on the canvas itself, with a pointer, the keyboard or
// the clipboard.

import type { Editor } from "../../core/editing/state.ts";
import { attachClipboardInput } from "./clipboard-input.ts";
import { attachKeyboard, type KeyboardHooks } from "./keyboard.ts";
import { attachPointerInput, type PointerHooks } from "./pointer-input.ts";

export type InteractionHooks = PointerHooks &
  KeyboardHooks & {
    /** A design file was dropped on the canvas. */
    openDesign(file: File): void;
  };

export function attachInteractions(editor: Editor, viewport: HTMLElement, hooks: InteractionHooks): void {
  const pointer = attachPointerInput(editor, viewport, hooks);
  attachKeyboard(editor, pointer, hooks);
  attachClipboardInput(editor, viewport, hooks.toast, hooks.openDesign);
}
