// Moves the view, not the design.

import type { Editor } from "../../core/editing/state.ts";
import type { Point } from "../coordinates.ts";
import type { Drag } from "./drag.ts";

export function startPan(editor: Editor, viewport: HTMLElement, start: Point): Drag {
  const { panX, panY } = editor.view;
  viewport.classList.add("is-panning");
  return {
    move({ screen }) {
      editor.view.panX = panX + (screen.x - start.x);
      editor.view.panY = panY + (screen.y - start.y);
      editor.emit();
    },
    end() {
      viewport.classList.remove("is-panning");
      editor.emit();
    },
    cancel: () => viewport.classList.remove("is-panning"),
  };
}
