// A small floating bar beside a multi-selection with the actions used most.

import { worldToScreen } from "../canvas/canvas.ts";
import { boundsOf } from "../core/layout.ts";
import type { Editor } from "../core/state.ts";
import { distributeLayers } from "../core/structure.ts";
import { el } from "../ui/dom.ts";
import { glyphButton, type Glyph } from "../ui/glyphs.ts";
import { align } from "../features/inspector/selection.ts";

const ALIGN_MODES: Array<["left" | "hcenter" | "right" | "top" | "vcenter" | "bottom", Glyph, string]> = [
  ["left", "align-left", "Align left"],
  ["hcenter", "center-x", "Center horizontally"],
  ["right", "align-right", "Align right"],
  ["top", "align-top", "Align top"],
  ["vcenter", "center-y", "Center vertically"],
  ["bottom", "align-bottom", "Align bottom"],
];

export interface SelectionToolbar {
  render(): void;
}

export function createSelectionToolbar(editor: Editor, viewport: HTMLElement): SelectionToolbar {
  const bar = el("div", "island selection-toolbar hidden");
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Align and distribute selection");
  bar.addEventListener("pointerdown", (event) => event.stopPropagation());
  const distribute: HTMLElement[] = [];
  for (const [mode, icon, label] of ALIGN_MODES) {
    bar.appendChild(glyphButton("ghost-btn small", icon, label, label, () => align(editor, mode)));
  }
  bar.appendChild(el("span", "selection-toolbar-sep"));
  for (const axis of ["x", "y"] as const) {
    const label = axis === "x" ? "Distribute horizontally" : "Distribute vertically";
    const button = glyphButton(`ghost-btn small space-${axis}`, `space-${axis}`, label, label, () =>
      editor.update((doc) => distributeLayers(doc, editor.selectedIds(), axis)),
    );
    distribute.push(button);
    bar.appendChild(button);
  }
  viewport.appendChild(bar);

  return {
    render() {
      const ids = editor.selectedIds();
      if (editor.readOnly || editor.isPending() || ids.length < 2) {
        bar.classList.add("hidden");
        return;
      }
      const bounds = boundsOf(ids.flatMap((id) => editor.layout().get(id) ?? []));
      if (!bounds) {
        bar.classList.add("hidden");
        return;
      }
      for (const button of distribute) button.hidden = ids.length < 3;
      const top = worldToScreen(editor.view, bounds.x + bounds.w / 2, bounds.y);
      const width = viewport.clientWidth;
      const x = width > 0 ? Math.min(Math.max(top.x, 110), width - 110) : top.x;
      bar.style.left = `${x}px`;
      bar.style.top = `${Math.max(52, top.y - 42)}px`;
      bar.classList.remove("hidden");
    },
  };
}
