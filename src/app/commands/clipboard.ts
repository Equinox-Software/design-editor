// Copying and pasting from menus, where the browser sends no paste event.

import { importImageFile } from "../../canvas/editing/image-import.ts";
import type { Point } from "../../canvas/coordinates.ts";
import { pasteIntoEditor } from "../../canvas/editing/actions.ts";
import { copyLayers } from "../../core/editing/clipboard.ts";
import type { Editor } from "../../core/editing/state.ts";
import { copyStyle, pasteStyle, type NodeStyle } from "../../core/editing/style-clipboard.ts";
import { toast } from "../base/toast.ts";
import { m } from "../base/i18n.ts";
import { findNode } from "../../core/design/tree.ts";

export interface Clipboard {
  copySelection(): void;
  /** Pastes at a point of the canvas, or where the user is looking. */
  pasteSelection(at?: Point): Promise<void>;
  copyStyle(): void;
  pasteStyle(): void;
}

export function createClipboard(editor: Editor, viewport: HTMLElement): Clipboard {
  /** The clipboard API needs permission; where it is refused, copies still work inside the editor. */
  let ownClipboard = "";
  let ownStyle: NodeStyle | null = null;
  const copySelection = (): void => {
    ownClipboard = copyLayers(editor.doc, editor.selectedIds());
    navigator.clipboard?.writeText(ownClipboard).catch(() => {});
  };
  const pasteSelection = async (at?: Point): Promise<void> => {
    try {
      const clipboard = navigator.clipboard as unknown as { read?: () => Promise<Array<{ types: string[]; getType: (type: string) => Promise<Blob> }>> };
      if (clipboard?.read) {
        for (const entry of await clipboard.read()) {
          const type = entry.types.find((candidate) => candidate.startsWith("image/"));
          if (!type) continue;
          const blob = await entry.getType(type);
          const file = new File([blob], type === "image/svg+xml" ? "pasted.svg" : "pasted-image.png", { type });
          const result = await importImageFile(editor, viewport, file, at);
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
    if (!pasteIntoEditor(editor, viewport, text, at)) toast(m.canvas_nothing_to_paste(), "warning");
  };

  const copySelectedStyle = (): void => {
    const [id] = editor.selectedIds();
    const node = id ? findNode(editor.doc.root, id) : null;
    if (!node) {
      toast(m.app_style_select_copy(), "warning");
      return;
    }
    ownStyle = copyStyle(node);
    toast(m.app_style_copied({ name: node.name }), "success");
  };
  const pasteSelectedStyle = (): void => {
    const ids = editor.selectedIds();
    if (!ownStyle) {
      toast(m.app_style_copy_first(), "warning");
      return;
    }
    if (ids.length === 0) {
      toast(m.app_style_select_paste(), "warning");
      return;
    }
    editor.update((doc) => {
      for (const id of ids) {
        const node = findNode(doc.root, id);
        if (node) pasteStyle(node, ownStyle!);
      }
    }, m.app_style_step());
  };

  return { copySelection, pasteSelection, copyStyle: copySelectedStyle, pasteStyle: pasteSelectedStyle };
}
