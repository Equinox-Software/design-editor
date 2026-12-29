// The file menu and the menu of the canvas.

import { deleteSelection, duplicateSelection, groupSelection, reorder, ungroupSelection } from "../canvas/actions.ts";
import { componentObstacle, mastersOf } from "../core/instances.ts";
import { findNode } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { countOverrides, detachCopy, dissolveComponent, resetCopy, selectedCopy } from "../canvas/component-actions.ts";
import { createMenu, type MenuItem } from "../ui/menu.ts";
import { keys } from "../ui/shortcut-label.ts";
import type { Actions } from "./actions.ts";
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
      { label: `Go to component ${copy.instance}`, disabled: !master, run: () => actions.jump(master!.id) },
      { label: "Reset changes of this copy", disabled: countOverrides(editor, copy) === 0, run: () => resetCopy(editor, copy.id) },
      { label: "Detach copy", run: () => detachCopy(editor, copy.id) },
    ];
  }
  if (node?.master) {
    const name = node.master;
    return [
      { label: `Insert copy of ${name}`, run: () => actions.insertCopy(name) },
      { label: "Dissolve component", run: () => dissolveComponent(editor, name) },
    ];
  }
  return [
    { label: "Create component", shortcut: keys("K", true), disabled: !node || componentObstacle(editor.doc, node.id) !== null, run: actions.makeComponent },
  ];
}

function canvasItems(editor: Editor, actions: Actions): MenuItem[] {
  const count = editor.selection.size;
  const none = count === 0;
  const single = count === 1 ? findNode(editor.doc.root, editor.selectedIds()[0]) : null;
  return [
    { label: "Copy", shortcut: keys("C"), disabled: none, run: actions.copy },
    { label: "Paste", shortcut: keys("V"), run: actions.paste },
    { label: "Copy style", shortcut: "Alt+C", disabled: none, run: actions.copyStyle },
    { label: "Paste style", shortcut: "Alt+V", disabled: none, run: actions.pasteStyle },
    { label: "Duplicate", shortcut: keys("D"), disabled: none, run: () => duplicateSelection(editor) },
    "separator",
    {
      label: "Group",
      shortcut: keys("G"),
      disabled: none,
      run: () => {
        if (!groupSelection(editor)) toast("Only layers of the same frame can be grouped, screens cannot", "warning");
      },
    },
    { label: "Ungroup", shortcut: keys("G", true), disabled: !single || single.children.length === 0, run: () => ungroupSelection(editor) },
    { label: "Bring forward", shortcut: keys("]"), disabled: !single, run: () => reorder(editor, 1) },
    { label: "Send backward", shortcut: keys("["), disabled: !single, run: () => reorder(editor, -1) },
    { label: single?.locked ? "Locked layer" : "Lock selection", disabled: none || Boolean(single?.locked), run: actions.lockSelection },
    { label: "Unlock all layers", disabled: !editor.doc.root.length, run: actions.unlockAll },
    { label: "Hide others", disabled: none, run: actions.hideOthers },
    { label: "Show all layers", run: actions.showAll },
    "separator",
    ...componentItems(editor, actions),
    "separator",
    { label: "Tag for the agent", shortcut: "A", disabled: none, run: actions.tagForAgent },
    { label: "Link a requirement…", disabled: none, run: actions.linkRequirement },
    "separator",
    { label: "Zoom to selection", shortcut: "2", disabled: none, run: actions.fitSelection },
    { label: "Preview", shortcut: "P", run: actions.preview },
    { label: "Accessibility preview", run: actions.toggleAccessibilityPreview },
    "separator",
    { label: "Delete", shortcut: "Del", disabled: none, run: () => deleteSelection(editor) },
  ];
}

function fileItems(editor: Editor, actions: Actions, views: Views, arePanelsShown: boolean): MenuItem[] {
  return [
    { label: "New design", run: actions.newDesign },
    { label: "Open file…", shortcut: keys("O"), run: actions.openFile },
    { label: "Projects…", run: actions.openProjects },
    "separator",
    { label: editor.file ? "Save to project" : "Save as .slate file", shortcut: keys("S"), run: actions.save },
    { label: "Export as PDF document…", run: actions.exportDocument },
    { label: "Copy share link", run: () => actions.shareLink() },
    { label: "Copy review link", run: () => actions.shareLink(true) },
    { label: "Share link options…", run: actions.shareOptions },
    { label: "Share on local network", run: actions.shareOnNetwork },
    "separator",
    { label: "Find and replace…", shortcut: keys("F"), run: () => actions.find() },
    { label: "Version history", run: () => views.open("history") },
    { label: "Push to the git provider", disabled: !editor.file, run: actions.push },
    { label: "Compare with the saved version", disabled: !editor.file?.version, run: actions.compareWithSaved },
    { label: "Compare with the code", disabled: !editor.doc.root.some((node) => node.source), run: actions.compareWithCode },
    "separator",
    { label: arePanelsShown ? "Hide panels" : "Show panels", shortcut: "\\", run: actions.togglePanels },
    { label: "Search everything", shortcut: keys("K"), run: actions.search },
    { label: "Settings", run: () => views.open("settings") },
    { label: "Welcome tour", run: actions.welcomeTour },
    { label: "What's new", run: actions.whatsNew },
    { label: "Reset feature hints", run: actions.resetFeatureHints },
    { label: "Keyboard shortcuts", shortcut: "?", run: () => actions.docs("shortcuts") },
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
