// Paints the window after each change.

import { type CanvasRefs, renderCanvas } from "../../canvas/canvas.ts";
import { focusRings, focusStops } from "../../core/checks/accessibility-preview.ts";
import type { Editor } from "../../core/editing/state.ts";

interface Painted {
  /** Follow every change, also during a drag. */
  following: Array<() => void>;
  /** Show the whole document, and wait for the end of a drag. */
  resting: Array<() => void>;
  last: Array<() => void>;
}

const paintCanvas = (canvas: CanvasRefs, editor: Editor): void =>
  renderCanvas(canvas, editor.doc, editor.layout(), editor.view, {
    selection: editor.selectedIds(),
    hoverId: editor.hoverId,
    marquee: editor.marquee,
    editingId: editor.editingId,
    editingTitleId: editor.titleEditingId,
    readOnly: editor.readOnly,
    comments: editor.comments,
    showComments: editor.showComments,
    guides: editor.guides,
    measurements: editor.measurements,
    dragReadout: editor.dragReadout,
    rulerGuides: editor.doc.guides,
    cropId: editor.cropId,
    drop: editor.drop,
    tags: editor.tags,
    focusRings: editor.accessibilityPreview ? focusRings(focusStops(editor.doc, editor.layout())) : undefined,
    revision: editor.docRevision,
    changedRoots: editor.changedRoots,
    look: editor.look,
  });

/** The result paints at once, not in the next frame: entering a text and focusing a new layer need the page to be current. */
export const createPainting =
  (editor: Editor, canvas: CanvasRefs, { following, resting, last }: Painted): (() => void) =>
  () => {
    paintCanvas(canvas, editor);
    for (const paint of following) paint();
    if (!editor.isPending()) for (const paint of resting) paint();
    for (const paint of last) paint();
  };
