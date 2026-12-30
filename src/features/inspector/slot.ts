// A frame inside of a main version that its copies can fill with something else.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { findParent } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../../paraglide/messages.js";
import { NOTE } from "../../ui/classes.ts";
import { el } from "../../ui/dom.ts";
import { textField } from "../../ui/fields.ts";
import { section } from "../../ui/section.ts";
import { updateSelected } from "./selection.ts";

function isInMaster(doc: DesignDoc, id: string): boolean {
  const parent = findParent(doc.root, id);
  return parent !== null && (Boolean(parent.master) || isInMaster(doc, parent.id));
}

/** Marks a frame as a named slot. */
export function renderSlotInspector(editor: Editor, container: HTMLElement, node: DesignNode): void {
  if (node.type !== "frame") return;
  const canChange = isInMaster(editor.doc, node.id);
  if (!canChange && node.slot === undefined) return;
  const box = section(container, m.inspector_slot());
  if (!canChange) {
    box.append(el("p", NOTE, m.inspector_slot_of({ name: node.slot! })));
    return;
  }
  const rename = (value: string): void =>
    updateSelected(editor, (target) => {
      const name = value.trim();
      if (name) target.slot = name;
      else delete target.slot;
    });
  box.append(textField(m.inspector_slot_name(), node.slot ?? "", rename, m.inspector_slot_example()), el("p", NOTE, m.inspector_slot_note()));
}
