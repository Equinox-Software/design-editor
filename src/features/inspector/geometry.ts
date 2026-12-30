// Position and size of the selected layer, and centering it in its parent.

import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { centeringParent, centerInParent } from "../../core/geometry/snap.ts";
import { m } from "../../paraglide/messages.js";
import { el } from "../../ui/dom.ts";
import { inRange, numberField } from "../../ui/fields.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { section } from "../../ui/section.ts";
import { setsSelected } from "./selection.ts";

const SIDES = ["x", "y", "w", "h"] as const;
type Side = (typeof SIDES)[number];

/** Shows the position and size of a layer while it is dragged, without rebuilding the inspector. */
export function syncInspectorGeometry(editor: Editor, container: HTMLElement): void {
  if (editor.selection.size !== 1) return;
  const node = editor.layout().get(editor.selectedIds()[0])?.node;
  if (!node) return;
  for (const side of SIDES) {
    const input = container.querySelector<HTMLInputElement>(`[data-geometry="${side}"] input`);
    const value = String(node[side]);
    if (input && input.value !== value) input.value = value;
  }
}

function sideField(editor: Editor, node: DesignNode, side: Side, label: string, least = -Infinity): HTMLElement {
  const field = numberField(
    label,
    node[side],
    setsSelected(editor, (target, value) => void (target[side] = Math.max(least, value))),
  );
  field.dataset.geometry = side;
  return Number.isFinite(least) ? inRange(field, least) : field;
}

export function renderGeometry(editor: Editor, container: HTMLElement, node: DesignNode): void {
  const canCenter = centeringParent(editor.doc, node.id) !== null;
  const center = (axis: "x" | "y", label: string, title: string): HTMLElement[] =>
    canCenter ? [glyphButton("btn btn-ghost btn-xs", `center-${axis}`, label, title, () => editor.update((doc) => centerInParent(doc, node.id, axis)))] : [];
  const grid = el("div", `grid gap-1.5 ${canCenter ? "with-centering grid-cols-[1fr_1fr_24px]" : "grid-cols-[1fr_1fr]"}`);
  grid.append(
    sideField(editor, node, "x", "X"),
    sideField(editor, node, "y", "Y"),
    ...center("x", m.inspector_center_h(), m.inspector_center_h_title()),
    sideField(editor, node, "w", m.inspector_w(), 1),
    sideField(editor, node, "h", m.inspector_h(), 1),
    ...center("y", m.inspector_center_v(), m.inspector_center_v_title()),
  );
  section(container, m.inspector_position_size()).append(grid);
}
