// The file menu, and what opens the menus of the canvas and of the screens.

import type { MenuContext } from "../canvas/pointer-input.ts";
import type { Editor } from "../core/state.ts";
import { createMenu, type MenuItem } from "../ui/menu.ts";
import { keys, showsShortcuts } from "../ui/shortcut-label.ts";
import type { Actions } from "./actions.ts";
import { canvasItems, screenItems } from "./canvas-menu.ts";
import { m } from "./i18n.ts";
import { $ } from "./page.ts";
import type { Views } from "./views.ts";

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
    ...(actions.update ? [{ label: m.update_title(), run: actions.update }] : []),
    ...(actions.whatsNew ? [{ label: m.whats_new(), run: actions.whatsNew }] : []),
    { label: m.menu_reset_hints(), run: actions.resetFeatureHints },
    ...(showsShortcuts() ? [{ label: m.menu_keyboard_shortcuts(), shortcut: "?", run: () => actions.docs("shortcuts") }] : []),
  ];
}

export interface Menus {
  /** Opens the menu of the canvas at a place of the window. */
  canvas(x: number, y: number, at?: MenuContext): void;
  /** Opens the menu of a screen in the Screens view. */
  screen(id: string, x: number, y: number): void;
}

/** Wires the file menu; the result opens the others. */
export function createMenus(editor: Editor, actions: Actions, views: Views, arePanelsShown: () => boolean): Menus {
  const menu = createMenu($("#menu"));
  const button = $<HTMLButtonElement>("#file-menu");
  button.addEventListener("click", () => {
    const box = button.getBoundingClientRect();
    menu.open(fileItems(editor, actions, views, arePanelsShown()), box.left, box.bottom + 8);
  });
  return {
    canvas: (x, y, at) => menu.open(canvasItems(editor, actions, x, y, at), x, y),
    screen: (id, x, y) => menu.open(screenItems(editor, actions, id), x, y),
  };
}
