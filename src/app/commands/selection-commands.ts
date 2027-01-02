// What commands do with the selected layers, and what they say about it.

import { deleteSelection, hideOtherSelection, setSelectionLocked, showAllLayersAction, unlockAllLayers } from "../../canvas/editing/actions.ts";
import { findNode } from "../../core/design/tree.ts";
import type { Editor } from "../../core/editing/state.ts";
import { m } from "../base/i18n.ts";
import { toast } from "../base/toast.ts";
import { copyLayersImage, exportLayersImage } from "../files/downloads.ts";
import type { Actions } from "./actions.ts";
import type { Clipboard } from "./clipboard.ts";

export type SelectionCommands = Pick<Actions, "cut" | "copyImage" | "exportImage" | "lockSelection" | "unlockAll" | "hideOthers" | "showAll">;

export const createSelectionCommands = (editor: Editor, clipboard: Clipboard): SelectionCommands => ({
  cut() {
    clipboard.copySelection();
    deleteSelection(editor);
  },
  copyImage: () => copyLayersImage(editor.doc, editor.look, editor.selectedIds()),
  exportImage() {
    const ids = editor.selectedIds();
    exportLayersImage(editor.doc, editor.look, ids, findNode(editor.doc.root, ids[0])?.name ?? editor.doc.name);
  },
  lockSelection() {
    const count = setSelectionLocked(editor, true);
    if (count > 0) toast(m.toast_layers_locked({ count }), "success");
    else toast(m.toast_select_to_lock(), "warning");
  },
  unlockAll() {
    const count = unlockAllLayers(editor);
    if (count > 0) toast(m.toast_layers_unlocked({ count }), "success");
    else toast(m.toast_no_locked(), "info");
  },
  hideOthers() {
    if (hideOtherSelection(editor) > 0) toast(m.toast_hid_others(), "success");
    else toast(m.toast_select_hide_others(), "warning");
  },
  showAll() {
    const count = showAllLayersAction(editor);
    toast(count > 0 ? m.toast_showed_hidden({ count }) : m.toast_all_visible(), "success");
  },
});
