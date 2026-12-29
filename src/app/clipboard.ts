// Copying and pasting from menus, where the browser sends no paste event.

import { importImageFile } from "../canvas/image-import.ts";
import { pasteIntoEditor } from "../canvas/actions.ts";
import { copyLayers } from "../core/clipboard.ts";
import type { Editor } from "../core/state.ts";
import { toast } from "./toast.ts";

export interface Clipboard {
  copySelection(): void;
  pasteSelection(): Promise<void>;
}

export function createClipboard(editor: Editor, viewport: HTMLElement): Clipboard {
  /** The clipboard API needs permission; where it is refused, copies still work inside the editor. */
  let ownClipboard = "";
  const copySelection = (): void => {
    ownClipboard = copyLayers(editor.doc, editor.selectedIds());
    navigator.clipboard?.writeText(ownClipboard).catch(() => {});
  };
  const pasteSelection = async (): Promise<void> => {
    try {
      const clipboard = navigator.clipboard as unknown as { read?: () => Promise<Array<{ types: string[]; getType: (type: string) => Promise<Blob> }>> };
      if (clipboard?.read) {
        for (const entry of await clipboard.read()) {
          const type = entry.types.find((candidate) => candidate.startsWith("image/"));
          if (!type) continue;
          const blob = await entry.getType(type);
          const file = new File([blob], type === "image/svg+xml" ? "pasted.svg" : "pasted-image.png", { type });
          const result = await importImageFile(editor, viewport, file);
          if (result.ok) {
            if (result.message) toast(result.message);
            return;
          }
        }
      }
    } catch {
      // Image clipboard access may be refused; fall back to text.
    }
    const text = await (navigator.clipboard?.readText() ?? Promise.reject()).catch(() => ownClipboard);
    if (!pasteIntoEditor(editor, viewport, text)) toast("Nothing to paste", "warning");
  };

  return { copySelection, pasteSelection };
}
