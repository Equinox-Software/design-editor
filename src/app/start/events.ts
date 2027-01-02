// What the keyboard, the pointer and other parts of the page ask for, and who answers.

import { attachInteractions } from "../../canvas/input/interaction.ts";
import type { IconRef } from "../../core/design/model.ts";
import { showIconInBrowser } from "../../features/icons/icon-browser-state.ts";
import { attachContextMenu } from "../../ui/context-menu.ts";
import { m } from "../base/i18n.ts";
import { $ } from "../base/page.ts";
import { focusToast, toast } from "../base/toast.ts";
import type { Actions } from "../commands/actions.ts";
import type { Menus } from "../commands/menus.ts";
import type { Parts } from "./parts.ts";

/** Views that Escape leaves for the canvas. */
const LEFT_WITH_ESCAPE = ["settings", "docs", "checks"] as const;

function connectCanvas({ editor, viewport, views, camera, navigation, files, agent, openDocs }: Parts, actions: Actions, menus: Menus): void {
  attachInteractions(editor, viewport, {
    focusAgent: agent.open,
    tag: actions.tagForAgent,
    save: actions.save,
    open: actions.openFile,
    openDesign: (file) => void files.open(file),
    shortcuts: () => openDocs("shortcuts"),
    preview: actions.preview,
    fit: actions.fitDesign,
    fitSelection: actions.fitSelection,
    palette: actions.search,
    find: () => actions.find(),
    component: actions.makeComponent,
    togglePanels: actions.togglePanels,
    contextMenu: menus.canvas,
    toast,
    zoomIn: camera.zoomIn,
    zoomOut: camera.zoomOut,
    navigate: navigation.toScreen,
    copyStyle: actions.copyStyle,
    pasteStyle: actions.pasteStyle,
    showTab: (index) => document.querySelectorAll<HTMLButtonElement>("#tabs .tab")[index]?.click(),
    leaveView: () => {
      if (LEFT_WITH_ESCAPE.some(views.isOpen)) views.open("canvas");
    },
    focusToast,
  });
}

/** The menus of a layer in the list and of a screen in the Screens view. */
function connectContextMenus({ editor }: Parts, menus: Menus): void {
  const layers = $("#layers-list");
  attachContextMenu(layers, (place) => {
    const row = place ? (place.target as HTMLElement).closest<HTMLElement>(".layer-row") : layers.querySelector<HTMLElement>(".layer-row.selected");
    if (!row || editor.readOnly) return;
    if (!editor.selection.has(row.dataset.id!)) editor.select([row.dataset.id!]);
    const box = row.getBoundingClientRect();
    menus.canvas(place?.clientX ?? box.left + 24, place?.clientY ?? box.bottom);
  });
  attachContextMenu($("#screens-body"), (place) => {
    const screen = ((place?.target ?? document.activeElement) as Element | null)?.closest<HTMLElement>("[data-frame]");
    if (!screen || editor.readOnly) return;
    const box = screen.getBoundingClientRect();
    menus.screen(screen.dataset.frame!, place?.clientX ?? box.left + 16, place?.clientY ?? box.top + 40);
  });
}

function connectWindow({ editor, views, closeDrawers, themePanel, preview, accessibility }: Parts): void {
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeDrawers();
    [themePanel, preview, accessibility].find((part) => part.isOpen())?.close();
  });
  window.addEventListener("editor:open-icons", (event) => {
    const ref = (event as CustomEvent<{ ref?: IconRef }>).detail?.ref;
    if (ref) showIconInBrowser(ref);
    views.open("icons");
  });
  window.addEventListener("editor:toast", (event) => {
    const message = (event as CustomEvent<{ message?: string }>).detail?.message;
    if (message) toast(message);
  });
  editor.onRestored = (copies) => toast(copies === 1 ? m.toast_restored_copies() : m.toast_restored_copies_many({ count: copies }), "warning");
}

export function connectEvents(parts: Parts, actions: Actions, menus: Menus): void {
  connectCanvas(parts, actions, menus);
  connectContextMenus(parts, menus);
  connectWindow(parts);
}
