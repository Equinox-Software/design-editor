// What the command search can run, reach or find.

import { componentsFor, type Framework } from "../../core/components/components.ts";
import { devices } from "../../core/design/devices.ts";
import { mastersOf } from "../../core/components/instances.ts";
import type { Editor } from "../../core/editing/state.ts";
import { viewports } from "../../core/geometry/viewport.ts";
import type { Command } from "../../ui/commands.ts";
import { altKey, keys, showsShortcuts } from "../../ui/shortcut-label.ts";
import { viewportInText } from "../../ui/device-names.ts";
import type { Actions } from "./actions.ts";
import { m } from "../base/i18n.ts";
import type { Views } from "../shell/views.ts";
import { walkNodes } from "../../core/design/tree.ts";
import { screenIdOf, screenStateOf } from "../../core/flow/screens.ts";

function editorCommands(editor: Editor, actions: Actions, views: Views): Command[] {
  const action = (title: string, run: () => void, shortcut?: string): Command => ({ title, detail: m.cmd_detail_action(), run, shortcut });
  return [
    action(m.cmd_preview(), actions.preview, "P"),
    action(m.cmd_accessibility(), actions.toggleAccessibilityPreview),
    action(m.cmd_new_screen(), actions.newScreen),
    action(m.cmd_new_design(), actions.newDesign),
    action(m.cmd_open_file(), actions.openFile, keys("O")),
    action(m.cmd_save(), actions.save, keys("S")),
    action(m.cmd_export_pdf(), actions.exportDocument),
    action(m.cmd_copy_share(), () => actions.shareLink()),
    action(m.cmd_copy_review(), () => actions.shareLink(true)),
    action(m.cmd_share_options(), actions.shareOptions),
    action(m.cmd_share_network(), actions.shareOnNetwork),
    action(m.cmd_copy_style(), actions.copyStyle, altKey("C")),
    action(m.cmd_paste_style(), actions.pasteStyle, altKey("V")),
    action(m.cmd_lock_selection(), actions.lockSelection),
    action(m.cmd_unlock_all(), actions.unlockAll),
    action(m.cmd_hide_others(), actions.hideOthers),
    action(m.cmd_show_all(), actions.showAll),
    action(m.cmd_fit_design(), actions.fitDesign, "0"),
    action(m.cmd_zoom_selection(), actions.fitSelection, "2"),
    action(m.cmd_toggle_panels(), actions.togglePanels, "\\"),
    action(m.cmd_projects(), actions.openProjects),
    action(m.cmd_find_replace(), () => actions.find(), keys("F")),
    action(m.cmd_replace_color(), () => actions.find("color")),
    ...(editor.file ? [action(m.cmd_push(), actions.push)] : []),
    action(m.cmd_compare_saved(), actions.compareWithSaved),
    action(m.cmd_compare_code(), actions.compareWithCode),
    action(m.cmd_create_component(), actions.makeComponent, keys("K", true)),
    action(m.cmd_import_svg(), actions.importSvg),
    action(m.cmd_add_guide_v(), () => actions.addGuide("x")),
    action(m.cmd_add_guide_h(), () => actions.addGuide("y")),
    action(m.cmd_clear_guides(), actions.clearGuides),
    action(m.cmd_tag_agent(), actions.tagForAgent, "A"),
    action(m.cmd_link_requirement(), actions.linkRequirement),
    action(m.cmd_open_settings(), () => views.open("settings")),
    action(m.cmd_open_checks(), () => views.open("checks")),
    action(m.cmd_open_texts(), () => views.open("texts")),
    action(m.cmd_docs(), () => actions.docs()),
    action(m.cmd_changelog(), () => actions.docs("changelog")),
    action(m.cmd_theme(), actions.openTheme),
    action(m.cmd_welcome_tour(), actions.welcomeTour),
    ...(actions.update ? [action(m.update_title(), actions.update)] : []),
    ...(actions.whatsNew ? [action(m.whats_new(), actions.whatsNew)] : []),
    action(m.cmd_reset_hints(), actions.resetFeatureHints),
    ...(showsShortcuts() ? [action(m.cmd_shortcuts(), () => actions.docs("shortcuts"), "?")] : []),
  ];
}

function layerCommands(editor: Editor, actions: Actions): Command[] {
  const commands: Command[] = [];
  const paths = new Map<string, string>();
  walkNodes(editor.doc.root, (node, parent) => {
    const path = parent ? (paths.get(parent.id) ?? "") : "";
    paths.set(node.id, path ? `${path} / ${node.name}` : node.name);
    if (parent) commands.push({ title: node.name, detail: path, run: () => actions.jump(node.id) });
  });
  return commands;
}

export function collectCommands(editor: Editor, actions: Actions, views: Views, framework: Framework): Command[] {
  const named = (detail: string, title: string, run: () => void): Command => ({ title, detail, run });
  return [
    ...views.links().map(({ label, open }) => named(m.cmd_go_to(), label, open)),
    ...editorCommands(editor, actions, views),
    ...[...mastersOf(editor.doc).keys()].map((name) => named(m.cmd_component(), m.cmd_insert_copy({ name }), () => actions.insertCopy(name))),
    ...componentsFor(framework).map(({ id, label }) => named(m.cmd_component(), m.cmd_add_component({ label }), () => actions.insertComponent(id))),
    ...viewports(devices()).map((preset) => named(m.preview(), m.cmd_preview_on({ label: viewportInText(preset) }), () => actions.previewAt(preset.id))),
    named(m.preview(), m.cmd_compare_sizes(), () => actions.previewAt("all")),
    ...editor.doc.root
      .filter((frame) => frame.type === "frame")
      .map((frame) => {
        const state = screenStateOf(frame);
        return named(m.cmd_screen(), state === "default" ? screenIdOf(frame) : `${screenIdOf(frame)} · ${state}`, () => actions.jump(frame.id));
      }),
    ...layerCommands(editor, actions),
  ];
}
