// What the menus of the canvas and of the Screens view offer: what the edit card
// beside the canvas has no button for, or all of it while the card is away.

import {
  deleteSelection,
  duplicateSelection,
  groupSelection,
  reorder,
  toggleSelectionLocked,
  toggleSelectionVisible,
  ungroupSelection,
} from "../../canvas/editing/actions.ts";
import { countOverrides, detachCopy, dissolveComponent, resetCopy, selectedCopy } from "../../canvas/editing/component-actions.ts";
import type { MenuContext } from "../../canvas/input/menu-input.ts";
import { addText } from "../../canvas/input/tools.ts";
import { componentObstacle, mastersOf } from "../../core/components/instances.ts";
import type { DesignNode } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { similarLayers } from "../../core/editing/structure.ts";
import type { MenuItem } from "../../ui/menu.ts";
import { altKey, keys } from "../../ui/shortcut-label.ts";
import type { Actions } from "./actions.ts";
import { m } from "../base/i18n.ts";
import { isInView } from "../base/page.ts";
import { toast } from "../base/toast.ts";
import { findNode, findParent, siblingsOf } from "../../core/design/tree.ts";
import { addScreen } from "../../core/flow/screens.ts";

const MOST_LAYERS_BELOW = 4;

/** Puts a line between the groups that have something in them. */
const separated = (...groups: MenuItem[][]): MenuItem[] =>
  groups.filter((group) => group.length > 0).flatMap((group, index): MenuItem[] => (index === 0 ? group : ["separator", ...group]));

const when = (condition: boolean, ...items: MenuItem[]): MenuItem[] => (condition ? items : []);

/** What the selection can do as, or with, a reusable component. */
function componentItems(editor: Editor, actions: Actions, node: DesignNode | null): MenuItem[] {
  const copy = selectedCopy(editor);
  if (copy) {
    const master = mastersOf(editor.doc).get(copy.instance!);
    return [
      ...when(master !== undefined, { label: m.menu_go_component({ name: copy.instance! }), run: () => actions.jump(master!.id) }),
      ...when(countOverrides(editor, copy) > 0, { label: m.menu_reset_copy(), run: () => resetCopy(editor, copy.id) }),
      { label: m.menu_detach_copy(), run: () => detachCopy(editor, copy.id) },
    ];
  }
  if (node?.master) return [{ label: m.menu_dissolve_component(), run: () => dissolveComponent(editor, node.master!) }];
  return when(node !== null && componentObstacle(editor.doc, node.id) === null, {
    label: m.inspector_create_component(),
    shortcut: keys("K", true),
    run: actions.makeComponent,
  });
}

/** Stands in for the edit card where there is no room for it, or no keyboard. */
function cardItems(editor: Editor, actions: Actions, nodes: DesignNode[], node: DesignNode | null): MenuItem[][] {
  const isLocked = nodes.every((entry) => entry.locked);
  return [
    componentItems(editor, actions, node),
    [
      { label: isLocked ? m.menu_unlock_selection() : m.menu_lock_selection(), shortcut: keys("L", true), run: () => toggleSelectionLocked(editor) },
      { label: m.menu_duplicate(), shortcut: keys("D"), run: () => duplicateSelection(editor) },
      { label: m.menu_delete(), shortcut: m.ui_key_delete(), run: () => deleteSelection(editor) },
    ],
  ];
}

function selectItems(editor: Editor, node: DesignNode | null, under: string[]): MenuItem[] {
  if (!node) return [];
  const parent = findParent(editor.doc.root, node.id);
  const others = under.filter((id) => id !== node.id && id !== parent?.id).slice(0, MOST_LAYERS_BELOW);
  const similar = similarLayers(editor.doc, node);
  const select = (id: string, name: string, shortcut?: string): MenuItem => ({
    label: m.menu_select_layer({ name }),
    shortcut,
    run: () => editor.select([id]),
  });
  return [
    ...(parent ? [select(parent.id, parent.name, `${m.ui_key_shift()}+${m.ui_key_enter()}`)] : []),
    ...others.flatMap((id) => {
      const other = findNode(editor.doc.root, id);
      return other ? [select(id, other.name)] : [];
    }),
    ...when(similar.length > 1, { label: m.menu_select_similar(), run: () => editor.select(similar) }),
  ];
}

const commentAt = ({ world }: MenuContext, x: number, y: number): void =>
  void window.dispatchEvent(new CustomEvent("editor:comment-request", { detail: { worldX: world.x, worldY: world.y, screenX: x, screenY: y } }));

function layerItems(editor: Editor, actions: Actions, at: MenuContext | undefined, x: number, y: number): MenuItem[] {
  const ids = editor.selectedIds();
  const nodes = ids.flatMap((id) => findNode(editor.doc.root, id) ?? []);
  const node = nodes.length === 1 ? nodes[0] : null;
  const siblings = node ? siblingsOf(editor.doc, node.id) : [];
  const place = node ? siblings.indexOf(node) : -1;
  const isHidden = nodes.every((entry) => !entry.visible);
  const group = (): void => {
    if (!groupSelection(editor)) toast(m.menu_group_warning(), "warning");
  };
  return separated(
    [
      { label: m.menu_cut(), shortcut: keys("X"), run: actions.cut },
      { label: m.menu_copy(), shortcut: keys("C"), run: actions.copy },
      { label: at ? m.menu_paste_here() : m.menu_paste(), shortcut: at ? undefined : keys("V"), run: () => actions.paste(at?.world) },
      { label: m.menu_copy_image(), run: actions.copyImage },
      { label: m.menu_export_image(), run: actions.exportImage },
    ],
    [
      { label: m.menu_copy_style(), shortcut: altKey("C"), run: actions.copyStyle },
      { label: m.menu_paste_style(), shortcut: altKey("V"), run: actions.pasteStyle },
    ],
    selectItems(editor, node, at?.under ?? []),
    [
      { label: m.menu_group(), shortcut: keys("G"), run: group },
      ...when((node?.children.length ?? 0) > 0, { label: m.menu_ungroup(), shortcut: keys("G", true), run: () => ungroupSelection(editor) }),
      ...when(place >= 0 && place < siblings.length - 1, { label: m.menu_bring_forward(), shortcut: keys("]"), run: () => reorder(editor, 1) }),
      ...when(place > 0, { label: m.menu_send_backward(), shortcut: keys("["), run: () => reorder(editor, -1) }),
      { label: isHidden ? m.menu_show_selection() : m.menu_hide_selection(), shortcut: keys("H", true), run: () => toggleSelectionVisible(editor) },
      { label: m.menu_hide_others(), run: actions.hideOthers },
    ],
    [
      { label: m.menu_preview_here(), run: () => actions.previewFrom(ids[0]) },
      ...(at ? [{ label: m.menu_comment_here(), run: () => commentAt(at, x, y) }] : []),
      { label: m.menu_tag_agent(), shortcut: "A", run: actions.tagForAgent },
      { label: m.menu_zoom_selection(), shortcut: "2", run: actions.fitSelection },
    ],
    ...(isInView("#inspector") ? [] : cardItems(editor, actions, nodes, node)),
  );
}

function emptyItems(editor: Editor, actions: Actions, at: MenuContext | undefined, x: number, y: number): MenuItem[] {
  const addScreenAt = ({ world }: MenuContext): void => {
    let id = "";
    editor.update((doc) => {
      const screen = addScreen(doc);
      if (!screen) return;
      Object.assign(screen, { x: Math.round(world.x), y: Math.round(world.y) });
      id = screen.id;
    });
    editor.select([id]);
  };
  return separated(
    [{ label: at ? m.menu_paste_here() : m.menu_paste(), shortcut: at ? undefined : keys("V"), run: () => actions.paste(at?.world) }],
    at
      ? [
          { label: m.menu_screen_here(), run: () => addScreenAt(at) },
          { label: m.menu_text_here(), run: () => addText(editor, at.world) },
          { label: m.menu_comment_here(), run: () => commentAt(at, x, y) },
        ]
      : [],
    [
      { label: m.menu_select_all(), shortcut: keys("A"), run: () => editor.select(editor.doc.root.map((node) => node.id)) },
      { label: m.cmd_fit_design(), shortcut: "0", run: actions.fitDesign },
      { label: m.menu_show_all(), run: actions.showAll },
      { label: m.menu_unlock_all(), run: actions.unlockAll },
    ],
    [
      { label: m.menu_accessibility_preview(), run: actions.toggleAccessibilityPreview },
      { label: m.cmd_toggle_panels(), shortcut: "\\", run: actions.togglePanels },
    ],
  );
}

export const canvasItems = (editor: Editor, actions: Actions, x: number, y: number, at?: MenuContext): MenuItem[] =>
  (editor.selection.size > 0 ? layerItems : emptyItems)(editor, actions, at, x, y);

/** For a screen in the Screens view. */
export function screenItems(editor: Editor, actions: Actions, id: string): MenuItem[] {
  const isStart = findNode(editor.doc.root, id)?.screen?.start === true;
  const makeStart = (): void =>
    editor.update((doc) => {
      for (const frame of doc.root) if (frame.screen?.start) frame.screen.start = false;
      const frame = findNode(doc.root, id);
      if (frame) frame.screen = { ...frame.screen, start: true };
    });
  const withSelected = (run: () => void) => (): void => {
    editor.select([id]);
    run();
  };
  return separated(
    [
      { label: m.menu_show_on_canvas(), run: () => actions.jump(id) },
      { label: m.menu_preview_here(), run: () => actions.previewFrom(id) },
    ],
    when(!isStart, { label: m.menu_make_start(), run: makeStart }),
    [
      { label: m.menu_copy_image(), run: withSelected(actions.copyImage) },
      { label: m.menu_duplicate(), run: withSelected(() => duplicateSelection(editor)) },
      { label: m.menu_delete(), run: withSelected(() => deleteSelection(editor)) },
    ],
  );
}
