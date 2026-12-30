// Copying, pasting and dropping files on the canvas.

import { isDesignFile } from "../../core/editing/design-file.ts";
import { copyLayers } from "../../core/editing/clipboard.ts";
import type { Editor } from "../../core/editing/state.ts";
import type { Toast } from "../../ui/alert.ts";
import { deleteSelection, pasteIntoEditor } from "../editing/actions.ts";
import { importImageFile, importImageFiles } from "../editing/image-import.ts";
import { ownsKeyboard } from "./keyboard-owner.ts";
import { pointerPlace } from "../coordinates.ts";
import { m } from "../../paraglide/messages.js";

const isImage = (file: File): boolean => file.type.startsWith("image/") || /\.(svg|png|jpe?g|gif|webp)$/i.test(file.name);

export function attachClipboardInput(editor: Editor, viewport: HTMLElement, toast: Toast, openDesign: (file: File) => void): void {
  viewport.addEventListener("dragover", (event) => {
    if (editor.readOnly || !event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  viewport.addEventListener("drop", (event) => {
    if (editor.readOnly) return;
    const dropped = [...(event.dataTransfer?.files ?? [])];
    if (dropped.length === 0) return;
    event.preventDefault();
    const files = dropped.filter(isImage);
    if (files.length === 0) {
      const design = dropped.find(({ name }) => isDesignFile(name));
      if (design) openDesign(design);
      else toast(m.canvas_drop_hint(), "warning");
      return;
    }
    void importImageFiles(editor, viewport, files, pointerPlace(editor, viewport, event).world).then(({ ok, message }) => {
      if (!ok) toast(message ?? m.canvas_images_not_added(), "error");
      else if (message) toast(message);
    });
  });

  for (const type of ["copy", "cut"] as const) {
    document.addEventListener(type, (event) => {
      // Text the user marked in a panel or a doc page is what they want to copy.
      if (!ownsKeyboard(editor, event.target) || !window.getSelection()?.isCollapsed) return;
      const text = copyLayers(editor.doc, editor.selectedIds());
      if (!text) return;
      event.preventDefault();
      event.clipboardData?.setData("text/plain", text);
      if (type === "cut") deleteSelection(editor);
    });
  }
  document.addEventListener("paste", (event) => {
    if (!ownsKeyboard(editor, event.target)) return;
    event.preventDefault();
    const item = [...(event.clipboardData?.items ?? [])].find(({ kind, type }) => kind === "file" && type.startsWith("image/"));
    const file = item?.getAsFile() ?? [...(event.clipboardData?.files ?? [])].find(isImage);
    if (file) {
      void importImageFile(editor, viewport, file).then(({ ok, message }) => {
        if (message) toast(message);
        else if (!ok) toast(m.canvas_image_not_pasted(), "error");
      });
      return;
    }
    if (!pasteIntoEditor(editor, viewport, event.clipboardData?.getData("text/plain") ?? "")) toast(m.canvas_nothing_to_paste(), "warning");
  });
}
