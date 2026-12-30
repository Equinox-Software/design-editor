// The preview over the whole window, and what stays usable beside it.

import { createPreview, type Preview } from "../../canvas/preview/preview.ts";
import type { Editor } from "../../core/editing/state.ts";
import { $, containsFocus } from "../base/page.ts";
import type { ThemePanel } from "./theme-panel.ts";
import { toast } from "../base/toast.ts";
import { rootFrameOf } from "../../core/flow/screens.ts";

export interface PreviewMode {
  preview: Preview;
  /** Opens the preview at the selected layer's screen, or where it was last. */
  open(): void;
}

export interface PreviewModeHooks {
  /** Called after the preview opened or closed, once its controls are drawn. */
  toggled(open: boolean): void;
}

export function createPreviewMode(editor: Editor, theme: () => ThemePanel, hooks: PreviewModeHooks = { toggled: () => {} }): PreviewMode {
  const root = $("#preview");
  const openButton = $<HTMLButtonElement>("#preview-open");
  const closeButton = $<HTMLButtonElement>("#preview-close");

  const toggled = (isOpen: boolean): void => {
    // The theme panel stays usable beside the preview; the editor behind it does not.
    const usable = new Set<Element>([root, theme().element, $("#toast")]);
    for (const child of root.parentElement!.children) if (!usable.has(child)) (child as HTMLElement).inert = isOpen;
    if (!isOpen) {
      openButton.focus();
      hooks.toggled(false);
      return;
    }
    if (matchMedia("(max-width: 720px)").matches) theme().close();
    if (!containsFocus(theme().element)) closeButton.focus();
    queueMicrotask(() => {
      if (preview.isOpen()) hooks.toggled(true);
    });
  };

  const preview = createPreview(
    {
      root,
      stage: $("#preview-stage"),
      controls: $("#preview-controls"),
      themeControls: $("#theme-preview"),
      info: $("#preview-info"),
      back: $<HTMLButtonElement>("#preview-back"),
      restart: $<HTMLButtonElement>("#preview-restart"),
      close: closeButton,
      story: $("#preview-story"),
    },
    { doc: () => editor.doc, revision: () => editor.docRevision, look: () => editor.look, toast, update: (change) => editor.update(change), toggled },
  );

  const open = (): void => {
    const [selected] = editor.selectedIds();
    preview.open(selected ? rootFrameOf(editor.doc, selected)?.id : undefined);
  };
  openButton.addEventListener("click", open);

  return { preview, open };
}
