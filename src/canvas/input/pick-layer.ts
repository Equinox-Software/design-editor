// Which layer a click means.

import { componentOf } from "../../core/components/components.ts";
import type { LayoutEntry } from "../../core/geometry/layout.ts";
import type { Editor } from "../../core/editing/state.ts";
import { isFormField } from "../../core/jsonforms/controls.ts";

const CONTROLS: ReadonlySet<string | null> = new Set([
  "button",
  "input",
  "chip",
  "checkbox",
  "radio",
  "autocomplete",
  "number-field",
  "date-picker",
  "color-button",
  "fab",
  "link",
  "badge",
  "rating",
  "kbd",
  "radial-progress",
]);

/**
 * The layer a click means. A control is picked and dragged as a whole; its
 * parts are reached with `deep`, or once one of them is selected.
 */
export function pickLayer(editor: Editor, hit: LayoutEntry | null, deep = false): LayoutEntry | null {
  if (!hit || deep) return hit;
  const entries = editor.layout();
  const parentOf = (entry: LayoutEntry): LayoutEntry | undefined => (entry.parentId ? entries.get(entry.parentId) : undefined);
  for (let entry: LayoutEntry | undefined = hit; entry; entry = parentOf(entry)) if (entry.node.locked) return null;
  let control: LayoutEntry | null = null;
  for (let entry: LayoutEntry | undefined = hit; entry; entry = parentOf(entry)) {
    if (CONTROLS.has(componentOf(entry.node, entry.parentId === null)) || isFormField(entry.node)) control = entry;
  }
  if (!control) return hit;
  for (const id of editor.selection) {
    let entry = entries.get(id);
    if (entry === control) continue;
    while (entry && entry !== control) entry = parentOf(entry);
    if (entry) return hit;
  }
  return control;
}
