// A small floating bar beside a multi-selection with the actions used most.

import { worldToScreen } from "../../canvas/coordinates.ts";
import type { Editor } from "../../core/editing/state.ts";
import { distributeLayers } from "../../core/editing/structure.ts";
import { el } from "../../ui/dom.ts";
import { glyphButton, type Glyph } from "../../ui/glyphs.ts";
import { align } from "../../features/inspector/selection.ts";
import { m } from "../base/i18n.ts";
import { boundsOf } from "../../core/geometry/box.ts";

const ALIGN_MODES: Array<["left" | "hcenter" | "right" | "top" | "vcenter" | "bottom", Glyph, () => string]> = [
  ["left", "align-left", () => m.align_left()],
  ["hcenter", "center-x", () => m.align_hcenter()],
  ["right", "align-right", () => m.align_right()],
  ["top", "align-top", () => m.align_top()],
  ["vcenter", "center-y", () => m.align_vcenter()],
  ["bottom", "align-bottom", () => m.align_bottom()],
];

export interface SelectionToolbar {
  render(): void;
}

export function createSelectionToolbar(editor: Editor, viewport: HTMLElement): SelectionToolbar {
  const bar = el(
    "div",
    "island selection-toolbar hidden bg-base-100 border border-field-line rounded-xl shadow-island absolute z-6 flex items-center gap-0.5 p-1 -translate-x-1/2 whitespace-nowrap [#stage:not([data-view=canvas])_&]:hidden",
  );
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", m.selection_toolbar());
  bar.addEventListener("pointerdown", (event) => event.stopPropagation());
  const distribute: HTMLElement[] = [];
  for (const [mode, icon, label] of ALIGN_MODES) {
    const text = label();
    bar.appendChild(glyphButton("btn btn-outline btn-xs", icon, text, text, () => align(editor, mode)));
  }
  bar.appendChild(el("span", "selection-toolbar-sep w-px h-4.5 my-0 mx-0.75 bg-base-300"));
  for (const axis of ["x", "y"] as const) {
    const label = axis === "x" ? m.distribute_x() : m.distribute_y();
    const button = glyphButton(`btn btn-outline btn-xs space-${axis}`, `space-${axis}`, label, label, () =>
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
