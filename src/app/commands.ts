// What the command search can run, reach or find.

import { componentsFor, type Framework } from "../core/components.ts";
import { devices } from "../core/devices.ts";
import { screenIdOf, screenStateOf } from "../core/flow.ts";
import { mastersOf } from "../core/instances.ts";
import { LOOKS } from "../core/looks.ts";
import { walkNodes } from "../core/model.ts";
import type { Editor } from "../core/state.ts";
import { viewports } from "../core/viewport.ts";
import type { Command } from "../ui/commands.ts";
import { keys } from "../ui/shortcut-label.ts";
import type { Actions } from "./actions.ts";
import type { Views } from "./views.ts";

function editorCommands(editor: Editor, actions: Actions, views: Views): Command[] {
  const action = (title: string, run: () => void, shortcut?: string): Command => ({ title, detail: "Action", run, shortcut });
  return [
    action("Preview the design", actions.preview, "P"),
    action("Accessibility preview", actions.toggleAccessibilityPreview),
    action("New screen", actions.newScreen),
    action("New design", actions.newDesign),
    action("Open file", actions.openFile, keys("O")),
    action("Save", actions.save, keys("S")),
    action("Export document (PDF)", actions.exportDocument),
    action("Copy share link", () => actions.shareLink()),
    action("Copy review link", () => actions.shareLink(true)),
    action("Share link options…", actions.shareOptions),
    action("Share on local network", actions.shareOnNetwork),
    action("Copy style", actions.copyStyle, "Alt+C"),
    action("Paste style", actions.pasteStyle, "Alt+V"),
    action("Lock selection", actions.lockSelection),
    action("Unlock all layers", actions.unlockAll),
    action("Hide other layers", actions.hideOthers),
    action("Show all layers", actions.showAll),
    action("Fit the design", actions.fitDesign, "0"),
    action("Zoom to selection", actions.fitSelection, "2"),
    action("Show or hide panels", actions.togglePanels, "\\"),
    action("Projects", actions.openProjects),
    action("Find and replace", () => actions.find(), keys("F")),
    action("Replace a color", () => actions.find("color")),
    ...(editor.file ? [action("Push to the git provider", actions.push)] : []),
    action("Compare with the saved version", actions.compareWithSaved),
    action("Compare with the code", actions.compareWithCode),
    action("Create component", actions.makeComponent, keys("K", true)),
    action("Import SVG as layers", actions.importSvg),
    action("Add vertical guide", () => actions.addGuide("x")),
    action("Add horizontal guide", () => actions.addGuide("y")),
    action("Clear guides", actions.clearGuides),
    action("Tag layers for the agent", actions.tagForAgent, "A"),
    action("Link a requirement to the selection", actions.linkRequirement),
    action("Open settings", () => views.open("settings")),
    action("Open checks", () => views.open("checks")),
    action("Open texts and translations", () => views.open("texts")),
    action("Documentation", () => actions.docs()),
    action("Changelog", () => actions.docs("changelog")),
    action("Theme and screens", actions.openTheme),
    action("Welcome tour", actions.welcomeTour),
    action("What's new", actions.whatsNew),
    action("Reset feature hints", actions.resetFeatureHints),
    action("Keyboard shortcuts", () => actions.docs("shortcuts"), "?"),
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
    ...views.links().map(({ label, open }) => named("Go to", label, open)),
    ...editorCommands(editor, actions, views),
    ...[...mastersOf(editor.doc).keys()].map((name) => named("Component", `Insert copy of ${name}`, () => actions.insertCopy(name))),
    ...componentsFor(framework).map(({ id, label }) => named("Component", `Add ${label}`, () => actions.insertComponent(id))),
    ...LOOKS.map(({ id, label }) => named("Component look", label, () => actions.chooseLook(id))),
    ...viewports(devices()).map(({ id, label }) => named("Preview", `Preview on ${label.toLowerCase()}`, () => actions.previewAt(id))),
    named("Preview", "Compare all sizes", () => actions.previewAt("all")),
    ...editor.doc.root
      .filter((frame) => frame.type === "frame")
      .map((frame) => {
        const state = screenStateOf(frame);
        return named("Screen", state === "default" ? screenIdOf(frame) : `${screenIdOf(frame)} · ${state}`, () => actions.jump(frame.id));
      }),
    ...layerCommands(editor, actions),
  ];
}
