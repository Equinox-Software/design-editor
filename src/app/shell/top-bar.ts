// The bar over the canvas: undo and redo, zoom, the name of the design, and what reviewers get instead.

import type { Editor } from "../../core/editing/state.ts";
import { keys } from "../../ui/shortcut-label.ts";
import type { Camera } from "./camera.ts";
import { m } from "../base/i18n.ts";
import { $, isReview } from "../base/page.ts";

/** Wires the bar; the result shows the state of the editor in it. */
export function createTopBar(editor: Editor, camera: Camera): () => void {
  const undo = $<HTMLButtonElement>("#undo");
  const redo = $<HTMLButtonElement>("#redo");
  const zoom = $<HTMLButtonElement>("#zoom-label");
  const name = $<HTMLInputElement>("#file-name");

  undo.title = m.undo_title({ key: keys("Z") });
  redo.title = m.redo_title({ key: keys("Z", true) });
  undo.setAttribute("aria-label", m.undo());
  redo.setAttribute("aria-label", m.redo());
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
    const undoLabel = editor.nextUndoLabel();
    const redoLabel = editor.nextRedoLabel();
    undo.title = undoLabel ? m.undo_named_title({ label: undoLabel, key: keys("Z") }) : m.undo_title({ key: keys("Z") });
    redo.title = redoLabel ? m.redo_named_title({ label: redoLabel, key: keys("Z", true) }) : m.redo_title({ key: keys("Z", true) });
    undo.setAttribute("aria-label", undoLabel ? `${m.undo()} ${undoLabel}` : m.undo());
    redo.setAttribute("aria-label", redoLabel ? `${m.redo()} ${redoLabel}` : m.redo());
    const nameText = editor.doc.name || m.untitled();
    if (document.activeElement !== name && name.value !== nameText) name.value = nameText;
  };
}
