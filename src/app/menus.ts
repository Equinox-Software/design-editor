// The file menu and the menu of the canvas.

import {
  deleteSelection,
  duplicateSelection,
  groupSelection,
  reorder,
  toggleSelectionLocked,
  toggleSelectionVisible,
  ungroupSelection,
} from "../canvas/actions.ts";
import { componentObstacle, mastersOf } from "../core/instances.ts";
import { findNode } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { countOverrides, detachCopy, dissolveComponent, resetCopy, selectedCopy } from "../canvas/component-actions.ts";
import { createMenu, type MenuItem } from "../ui/menu.ts";
import { keys, showsShortcuts } from "../ui/shortcut-label.ts";
import type { Actions } from "./actions.ts";
import { m } from "./i18n.ts";
import { $ } from "./page.ts";
import { toast } from "./toast.ts";
import type { Views } from "./views.ts";

/** What the selection can do as, or with, a reusable component. */
function componentItems(editor: Editor, actions: Actions): MenuItem[] {
  const ids = editor.selectedIds();
  const node = ids.length === 1 ? findNode(editor.doc.root, ids[0]) : null;
  const copy = selectedCopy(editor);
  if (copy) {
    const master = mastersOf(editor.doc).get(copy.instance!);
    return [
      { label: m.menu_go_component({ name: copy.instance! }), disabled: !master, run: () => actions.jump(master!.id) },
      { label: m.menu_reset_copy(), disabled: countOverrides(editor, copy) === 0, run: () => resetCopy(editor, copy.id) },
      { label: m.menu_detach_copy(), run: () => detachCopy(editor, copy.id) },
    ];
  }
  if (node?.master) {
    const name = node.master;
    return [
      { label: m.cmd_insert_copy({ name }), run: () => actions.insertCopy(name) },
      { label: m.menu_dissolve_component(), run: () => dissolveComponent(editor, name) },
    ];
  }
  return [
    {
      label: m.inspector_create_component(),
      shortcut: keys("K", true),
      disabled: !node || componentObstacle(editor.doc, node.id) !== null,
      run: actions.makeComponent,
    },
  ];
}

function canvasItems(editor: Editor, actions: Actions): MenuItem[] {
  const count = editor.selection.size;
  const none = count === 0;
  const single = count === 1 ? findNode(editor.doc.root, editor.selectedIds()[0]) : null;
  const nodes = editor.selectedIds().flatMap((id) => findNode(editor.doc.root, id) ?? []);
  const isLocked = nodes.length > 0 && nodes.every((node) => node.locked);
  const isHidden = nodes.length > 0 && nodes.every((node) => !node.visible);
  return [
    { label: m.menu_copy(), shortcut: keys("C"), disabled: none, run: actions.copy },
    { label: m.menu_paste(), shortcut: keys("V"), run: actions.paste },
    { label: m.menu_copy_style(), shortcut: "Alt+C", disabled: none, run: actions.copyStyle },
    { label: m.menu_paste_style(), shortcut: "Alt+V", run: actions.pasteStyle },
    { label: m.menu_duplicate(), shortcut: keys("D"), disabled: none, run: () => duplicateSelection(editor) },
    "separator",
    {
      label: m.menu_group(),
      shortcut: keys("G"),
      disabled: none,
      run: () => {
        if (!groupSelection(editor)) toast(m.menu_group_warning(), "warning");
      },
    },
    { label: m.menu_ungroup(), shortcut: keys("G", true), disabled: !single || single.children.length === 0, run: () => ungroupSelection(editor) },
    { label: m.menu_bring_forward(), shortcut: keys("]"), disabled: !single, run: () => reorder(editor, 1) },
    { label: m.menu_send_backward(), shortcut: keys("["), disabled: !single, run: () => reorder(editor, -1) },
    {
      label: isLocked ? m.menu_unlock_selection() : m.menu_lock_selection(),
      shortcut: keys("L", true),
      disabled: none,
      run: () => toggleSelectionLocked(editor),
    },
    {
      label: isHidden ? m.menu_show_selection() : m.menu_hide_selection(),
      shortcut: keys("H", true),
      disabled: none,
      run: () => toggleSelectionVisible(editor),
    },
    { label: m.menu_unlock_all(), disabled: !editor.doc.root.length, run: actions.unlockAll },
    { label: m.menu_hide_others(), disabled: none, run: actions.hideOthers },
    { label: m.menu_show_all(), run: actions.showAll },
    "separator",
    ...componentItems(editor, actions),
    "separator",
    { label: m.menu_tag_agent(), shortcut: "A", disabled: none, run: actions.tagForAgent },
    { label: m.menu_link_requirement(), disabled: none, run: actions.linkRequirement },
    "separator",
    { label: m.menu_zoom_selection(), shortcut: "2", disabled: none, run: actions.fitSelection },
    { label: m.preview(), shortcut: "P", run: actions.preview },
    { label: m.menu_accessibility_preview(), run: actions.toggleAccessibilityPreview },
    "separator",
    { label: m.menu_delete(), shortcut: "Del", disabled: none, run: () => deleteSelection(editor) },
  ];
}

function fileItems(editor: Editor, actions: Actions, views: Views, arePanelsShown: boolean): MenuItem[] {
  return [
    { label: m.menu_new_design(), run: actions.newDesign },
    { label: m.menu_open_file(), shortcut: keys("O"), run: actions.openFile },
    { label: m.menu_open_projects(), run: actions.openProjects },
    "separator",
    { label: editor.file ? m.menu_save_project() : m.menu_save_file(), shortcut: keys("S"), run: actions.save },
    { label: m.menu_export_pdf(), run: actions.exportDocument },
    { label: m.menu_copy_share(), run: () => actions.shareLink() },
    { label: m.menu_copy_review(), run: () => actions.shareLink(true) },
    { label: m.menu_share_options(), run: actions.shareOptions },
    { label: m.menu_share_network(), run: actions.shareOnNetwork },
    "separator",
    { label: m.menu_find_replace(), shortcut: keys("F"), run: () => actions.find() },
    { label: m.undo_history(), run: () => $("#history-open").click() },
    { label: m.menu_version_history(), run: () => views.open("history") },
    { label: m.menu_push(), disabled: !editor.file, run: actions.push },
    { label: m.menu_compare_saved(), disabled: !editor.file?.version, run: actions.compareWithSaved },
    { label: m.menu_compare_code(), disabled: !editor.doc.root.some((node) => node.source), run: actions.compareWithCode },
    "separator",
    { label: arePanelsShown ? m.menu_hide_panels() : m.menu_show_panels(), shortcut: "\\", run: actions.togglePanels },
    { label: m.menu_search_everything(), shortcut: keys("K"), run: actions.search },
    { label: m.menu_settings(), run: () => views.open("settings") },
    { label: m.menu_welcome_tour(), run: actions.welcomeTour },
    ...(actions.whatsNew ? [{ label: m.whats_new(), run: actions.whatsNew }] : []),
    { label: m.menu_reset_hints(), run: actions.resetFeatureHints },
    ...(showsShortcuts() ? [{ label: m.menu_keyboard_shortcuts(), shortcut: "?", run: () => actions.docs("shortcuts") }] : []),
  ];
}

/** Wires the file menu; the result opens the menu of the canvas at a place of the window. */
export function createMenus(editor: Editor, actions: Actions, views: Views, arePanelsShown: () => boolean): (x: number, y: number) => void {
  const menu = createMenu($("#menu"));
  const button = $<HTMLButtonElement>("#file-menu");
  button.addEventListener("click", () => {
    const box = button.getBoundingClientRect();
    menu.open(fileItems(editor, actions, views, arePanelsShown()), box.left, box.bottom + 8);
  });
  return (x, y) => menu.open(canvasItems(editor, actions), x, y);
}
