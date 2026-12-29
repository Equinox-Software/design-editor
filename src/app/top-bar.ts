// The bar over the canvas: undo and redo, zoom, the name of the design, and what reviewers get instead.

import type { Editor } from "../core/state.ts";
import { keys } from "../ui/shortcut-label.ts";
import type { Camera } from "./camera.ts";
import { $, isReview } from "./page.ts";

/** Wires the bar; the result shows the state of the editor in it. */
export function createTopBar(editor: Editor, camera: Camera): () => void {
  const undo = $<HTMLButtonElement>("#undo");
  const redo = $<HTMLButtonElement>("#redo");
  const zoom = $<HTMLButtonElement>("#zoom-label");
  const name = $<HTMLInputElement>("#file-name");

  undo.title = `Undo (${keys("Z")})`;
  redo.title = `Redo (${keys("Z", true)})`;
  undo.addEventListener("click", () => editor.undo());
  redo.addEventListener("click", () => editor.redo());
  $<HTMLButtonElement>("#zoom-in").addEventListener("click", camera.zoomIn);
  $<HTMLButtonElement>("#zoom-out").addEventListener("click", camera.zoomOut);
  zoom.addEventListener("click", () => {
    editor.view.zoom = 1;
    editor.emit();
  });
  name.addEventListener("change", () => {
    editor.update((doc) => {
      doc.name = name.value.trim().replace(/\.slate$/i, "") || "untitled";
    });
  });

  if (isReview) {
    name.readOnly = true;
    name.tabIndex = -1;
    $<HTMLButtonElement>("#review-edit").addEventListener("click", () => {
      const url = new URL(location.href);
      url.searchParams.delete("view");
      location.href = url.href;
    });
  }

  return () => {
    const zoomText = `${Math.round(editor.view.zoom * 100)}%`;
    if (zoom.textContent !== zoomText) zoom.textContent = zoomText;
    undo.disabled = !editor.canUndo();
    redo.disabled = !editor.canRedo();
    const nameText = editor.doc.name || "untitled";
    if (document.activeElement !== name && name.value !== nameText) name.value = nameText;
  };
}
