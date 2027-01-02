// What each action does, with the parts of the app.

import { addScreen } from "../../core/flow/screens.ts";
import { openDocumentDialog } from "../../features/document/document-view.ts";
import { m } from "../base/i18n.ts";
import { toast } from "../base/toast.ts";
import type { Actions } from "../commands/actions.ts";
import { createSelectionCommands } from "../commands/selection-commands.ts";
import { shareLink, shareOnLocalNetwork } from "../sharing/share-link.ts";
import { openShareOptions } from "../sharing/share-options.ts";
import type { Parts } from "./parts.ts";

const fileActions = ({ editor, files, projectFiles, tools, comparisons, codeScreens }: Parts) =>
  ({
    newDesign: files.create,
    openFile: files.pick,
    openProjects: projectFiles.openList,
    save: files.save,
    exportDocument: () => openDocumentDialog(editor, { toast, installLatex: tools.forDocuments }),
    shareLink: (isForReview) => void shareLink(editor.doc, { review: isForReview }),
    shareOnNetwork: () => void shareOnLocalNetwork(editor.doc),
    shareOptions: () => openShareOptions(editor),
    push: () => {
      if (editor.file) void projectFiles.git.push(editor.file.project);
    },
    compareWithSaved: () => void comparisons.withSaved(),
    compareWithCode: () => void codeScreens.compare(),
  }) satisfies Partial<Actions>;

const viewActions = ({ editor, camera, navigation, sidePanels, accessibility, themePanel, preview, openPreview, openDocs, find, replayTour }: Parts) =>
  ({
    find: (mode) => find.open(mode),
    togglePanels: sidePanels.toggle,
    preview: openPreview,
    previewFrom: (id) => {
      editor.select([id]);
      openPreview();
    },
    previewAt: (size) => preview.pickViewport(size),
    toggleAccessibilityPreview: () => accessibility.toggle(),
    fitDesign: camera.fitDesign,
    fitSelection: camera.fitSelection,
    jump: navigation.jump,
    openTheme: themePanel.open,
    docs: openDocs,
    welcomeTour: replayTour,
  }) satisfies Partial<Actions>;

const layerActions = ({ editor, navigation, clipboard, insertion, rulers, sidePanels, agent }: Parts) =>
  ({
    ...createSelectionCommands(editor, clipboard),
    copy: clipboard.copySelection,
    paste: (at) => void clipboard.pasteSelection(at),
    copyStyle: clipboard.copyStyle,
    pasteStyle: clipboard.pasteStyle,
    newScreen: () => {
      let id = "";
      editor.update((doc) => {
        id = addScreen(doc)?.id ?? "";
      });
      navigation.jump(id);
    },
    makeComponent: insertion.makeComponent,
    insertCopy: insertion.copy,
    insertComponent: insertion.component,
    importSvg: insertion.pickSvg,
    addGuide: rulers.addGuide,
    clearGuides: rulers.clearGuides,
    tagForAgent: agent.tagSelection,
    linkRequirement: sidePanels.linkRequirement,
  }) satisfies Partial<Actions>;

/** `search` opens the search for commands, which needs the actions itself. */
export const createActions = (parts: Parts, search: () => void): Actions => ({
  ...fileActions(parts),
  ...viewActions(parts),
  ...layerActions(parts),
  search,
  get whatsNew() {
    return parts.news.show;
  },
  get update() {
    return parts.updates()?.open ?? null;
  },
  resetFeatureHints: () => {
    parts.featureHints.reset();
    parts.views.open("canvas");
    toast(m.toast_hints_reset(), "success");
  },
});
