// Boots the editor: creates the parts of the app and connects them. Each part
// lives in src/app/ and says at its top what it is for.

import { $, containsFocus, isReview } from "./app/base/page.ts";
import { createAccessibilityPreview } from "./app/panels/accessibility-preview.ts";
import { createAgentPanel } from "./app/panels/agent-panel.ts";
import type { Actions } from "./app/commands/actions.ts";
import { createAutoSave } from "./app/files/autosave.ts";
import { createCamera } from "./app/shell/camera.ts";
import { createChecks } from "./app/panels/checks.ts";
import { createClipboard } from "./app/commands/clipboard.ts";
import { createCodeScreens } from "./app/files/code-screens.ts";
import { agentInfo } from "./api/agents.ts";
import type { Connection } from "./api/atlassian.ts";
import { createCodeView } from "./app/panels/code-view.ts";
import { collectCommands } from "./app/commands/commands.ts";
import { createCommentsPanel } from "./app/panels/comments-panel.ts";
import { createComparisons } from "./app/files/comparisons.ts";
import { copyLayersImage, copyText, downloadText, exportLayersImage, exportScreens } from "./app/files/downloads.ts";
import { createDrawers } from "./app/shell/drawers.ts";
import { createEguiView } from "./app/panels/egui-view.ts";
import { createFeatureHints } from "./app/greetings/feature-hints.ts";
import { createFiles } from "./app/files/files.ts";
import { createHistoryPanel } from "./app/panels/history-panel.ts";
import { attachHover } from "./app/shell/hover.ts";
import { applyLanguageToDocument, m } from "./app/base/i18n.ts";
import { createInsertion } from "./app/commands/insertion.ts";
import { createLargeFileNotice } from "./app/files/large-file.ts";
import { createJsonFormsView } from "./app/panels/jsonforms-view.ts";
import { createLinking } from "./app/commands/linking.ts";
import { createLiveView } from "./app/panels/live-view.ts";
import { createLooks } from "./app/settings/look.ts";
import { createMenus } from "./app/commands/menus.ts";
import { createNavigation } from "./app/shell/navigation.ts";
import { createPreferences } from "./app/settings/preferences.ts";
import { createPreviewMode } from "./app/panels/preview-mode.ts";
import { createProjectFiles } from "./app/files/project-files.ts";
import { createRulers } from "./app/shell/rulers.ts";
import { createSaveStatus } from "./app/files/save-status.ts";
import { createSelectionToolbar } from "./app/shell/selection-toolbar.ts";
import { createSettingsPanel } from "./app/panels/settings-panel.ts";
import { shareLink, shareOnLocalNetwork } from "./app/sharing/share-link.ts";
import { openShareOptions } from "./app/sharing/share-options.ts";
import { createSidePanels } from "./app/shell/side-panels.ts";
import { browserLocal, startEditor } from "./app/base/storage.ts";
import { createThemePanel } from "./app/panels/theme-panel.ts";
import { createTheme, loadStartTheme } from "./app/settings/theme.ts";
import { focusToast, toast } from "./app/base/toast.ts";
import { createToolbar } from "./app/shell/toolbar.ts";
import { createToolsSetup } from "./app/settings/tools-setup.ts";
import { createTopBar } from "./app/shell/top-bar.ts";
import { attachRegions } from "./app/shell/regions.ts";
import { createSheets } from "./app/shell/sheets.ts";
import { createViews } from "./app/shell/views.ts";
import { createUpdates, type Updates } from "./app/greetings/updates.ts";
import { greetWithNews, type News, readNews, showWhatsNew } from "./app/greetings/whats-new.ts";
import { type CanvasRefs, renderCanvas } from "./canvas/canvas.ts";
import { attachInteractions } from "./canvas/input/interaction.ts";
import { loadDevices } from "./core/design/devices.ts";
import { focusRings, focusStops } from "./core/checks/accessibility-preview.ts";
import { loadOwnFont } from "./core/design/fonts.ts";
import { icons } from "./core/icons/icons.ts";
import type { IconRef } from "./core/design/model.ts";
import { createComponentsView } from "./features/components/component-view.ts";
import { createDocsView } from "./features/docs/docs.ts";
import { openDocumentDialog } from "./features/document/document-view.ts";
import { createFindView } from "./features/find/find-view.ts";
import { loadIconBrowserState, showIconInBrowser } from "./features/icons/icon-browser-state.ts";
import { renderIconBrowser } from "./features/icons/icon-browser.ts";
import { renderChecks } from "./features/checks/checks-panel.ts";
import { applyFixes, type LayerFix } from "./features/checks/issues.ts";
import { layerIssues } from "./features/checks/issue-card.ts";
import { renderOverview } from "./features/overview/overview.ts";
import { renderScreens } from "./features/screens/screens.ts";
import { deleteSelection, hideOtherSelection, setSelectionLocked, showAllLayersAction, unlockAllLayers } from "./canvas/editing/actions.ts";
import { renderTokens } from "./features/tokens/tokens.ts";
import { welcomeDoc } from "./features/projects/welcome.ts";
import { shouldShowTour, showTour } from "./features/tour/tour.ts";
import { serializeDesign } from "./core/format/serialize.ts";
import { createTrackingView } from "./features/tracking/tracking-view.ts";
import { createTranslationsView } from "./features/translations/translations-view.ts";
import { registerApp } from "./platform/app-shell.ts";
import { attachContextMenu } from "./ui/context-menu.ts";
import { showPageGlyphs } from "./ui/glyphs.ts";
import { createPalette } from "./ui/palette.ts";
import { keys } from "./ui/shortcut-label.ts";
import { installTooltips } from "./ui/tooltip.ts";
import { localizeShell } from "./app/shell/shell-i18n.ts";
import { findNode } from "./core/design/tree.ts";
import { addScreen } from "./core/flow/screens.ts";
import type { CheckFinding } from "./core/checks/findings.ts";

localizeShell();
applyLanguageToDocument();
const stage = $("#stage");
stage.dataset.view = "canvas";
stage.classList.toggle("review", isReview);
showPageGlyphs(document);
loadDevices(browserLocal);
loadIconBrowserState();

const [editor, startTheme] = await Promise.all([startEditor(), loadStartTheme()]);

// ------------------------------------------------------------ canvas and its surroundings

const viewport = $("#viewport");
const canvas: CanvasRefs = { viewport, world: $("#world"), overlay: $("#overlay") };
const closeDrawers = createDrawers(viewport);
const featureHints = createFeatureHints({ storage: browserLocal });
const views = createViews(
  stage,
  () => editor.look,
  closeDrawers,
  (tab) => {
    if (tab === "screens" || tab === "icons" || tab === "live" || tab === "checks") featureHints.visit(tab);
    else featureHints.close();
  },
);
const camera = createCamera(editor, viewport);
const { jump, toScreen } = createNavigation(editor, camera, views);
const looks = createLooks(editor, views);
const showCanvas = (): void => views.open("canvas");
const accessibility = createAccessibilityPreview(editor, stage, jump);

const rulers = createRulers(editor, camera, canvas.overlay);
const renderTool = createToolbar(editor, viewport);
const renderTopBar = createTopBar(editor, camera);
const fixFindings = (fixes: readonly LayerFix[], label: string): void => {
  let isFixed = false;
  editor.update((doc) => {
    isFixed = applyFixes(doc, fixes);
  }, label);
  if (isFixed) toast(label, "success");
};
const findingsOf = (id: string): CheckFinding[] => checks.known().filter((finding) => finding.nodeId === id);
const sidePanels = createSidePanels(editor, stage, () => ({
  framework: looks.framework(),
  issues: (id) => layerIssues(editor.doc, findingsOf(id), fixFindings),
  issuesKey: JSON.stringify(editor.selectedIds().slice(0, 1).flatMap(findingsOf)),
}));
const largeFile = createLargeFileNotice(
  editor,
  stage,
  {
    hidePanels: () => {
      if (sidePanels.areShown()) sidePanels.toggle();
    },
    focusLayers: () => {
      if (!sidePanels.areShown()) sidePanels.toggle();
      $("#layers-filter").focus();
    },
  },
  { storage: browserLocal },
);
const renderComments = createCommentsPanel(editor, viewport, canvas.overlay);
const historyPanel = createHistoryPanel(editor);
const checks = createChecks(editor, sidePanels.render);
const clipboard = createClipboard(editor, viewport);
const selectionToolbar = createSelectionToolbar(editor, viewport);
const insertion = createInsertion(editor, camera, views);

// ------------------------------------------------------------ settings, theme and preview

const preferences = createPreferences(editor, stage, {
  changed(now, before) {
    if (now.autoSave !== before.autoSave || now.autoSaveInterval !== before.autoSaveInterval) autoSave.replan();
  },
  changedElsewhere: () => settings.render(),
});

const theme = createTheme(startTheme);
const themePanel = createThemePanel(theme, {
  renderCode: (host) => settings.renderCode(host),
  opened: () => preview.render(),
  focusBehind: (toggle) => (preview.isOpen() ? $("#preview-close") : toggle).focus(),
});
theme.onChange(() => settings.render());
const { preview, open: openPreview } = createPreviewMode(editor, themePanel, {
  toggled(open) {
    if (open) featureHints.visit("preview");
    else featureHints.close("preview");
  },
});

const docs = createDocsView($("#docs-nav"), $("#docs-article"));
const openDocs = (page?: string): void => {
  views.open("docs");
  docs.show(page);
};

/** Null until it is read, or when there is nothing to tell. */
let news: News | null = null;
const whatsNewOptions = { storage: browserLocal, openChangelog: () => openDocs("changelog") };
const newsAction = (): (() => void) | null => news && (() => void showWhatsNew(news!.latest, whatsNewOptions));

/** Texts can have another width now. */
const fontChanged = (): void => {
  editor.emit();
  render();
};

let updates: Updates | null = null;
/** The connection to Jira and Confluence; null until it is known. */
let atlassian: Connection | null = null;
const settings = createSettingsPanel(editor, views, preferences, looks, {
  links: () => ({
    docs: () => openDocs(),
    changelog: () => openDocs("changelog"),
    shortcuts: () => openDocs("shortcuts"),
    tour: () => actions.welcomeTour(),
    whatsNew: newsAction() ?? undefined,
  }),
  theme: () => ({
    mode: theme.state().mode,
    set: theme.setMode,
    customize: () => {
      showCanvas();
      if (theme.state().mode !== "custom") theme.setMode("custom");
      themePanel.open();
    },
  }),
  setProjectLook: (project, look) => void files.projects.setLook(project, look),
  frameworkSelect: (project) => files.projects.frameworkSelect(project),
  gitRow: (project) => files.git.row(project),
  atlassian: () => ({
    connection: atlassian,
    connect: () => tracking.connect(),
    disconnect: () => void tracking.disconnect(),
    openRequirements: () => views.open("requirements"),
  }),
  updates: () => updates?.settings() ?? null,
  fontChanged,
  devicesChanged: () => {
    preview.render();
    render();
  },
});

// ------------------------------------------------------------ projects and files

const live = createLiveView(editor, (id) => {
  jump(id);
  camera.fitSelection();
});
const linking = createLinking(editor, stage, viewport, views);
const tracking = createTrackingView(editor, $("#requirements-body"), {
  toast,
  jump,
  linkOnCanvas: linking.start,
  play: (story) => preview.playStory(story),
  record: (story) => preview.recordStory(story),
  connectionChanged(connection) {
    const isNew = JSON.stringify(connection) !== JSON.stringify(atlassian);
    atlassian = connection;
    if (isNew) settings.render();
  },
});
void agentInfo().then((found) => found && tracking.learnConnection());
const comparisons = createComparisons(editor);
const tools = createToolsSetup();
const codeOptions = () => ({ lang: preferences.get().codeLanguage, ...preview.deviceSize() });

const files = createProjectFiles(
  editor,
  { camera, views, looks, preferences, comparisons, tools, stage, closeDrawers },
  {
    code: {
      options: codeOptions,
      device: () => preview.device(),
      change: ({ lang, device }) => {
        if (lang) preferences.change({ ...preferences.get(), codeLanguage: lang });
        if (device) preview.setViewport(device);
      },
    },
    codeScreens: () => codeScreens,
    openLive: (url) => {
      views.open("live");
      live.open(url);
    },
    projectChanged: () => {
      settings.render();
      tracking.projectOpened();
    },
  },
);
const { session } = files;
const codeScreens = createCodeScreens(editor, camera, views, { options: codeOptions, opened: () => session.check(), compare: comparisons.withOpen });
const localFiles = createFiles(editor, session, camera, views);
const agent = createAgentPanel(editor, session, preferences, jump);

async function replayIntro(): Promise<void> {
  if (await files.openExample()) showTour({ storage: browserLocal });
}

/** The first start: a design somebody already has stays open instead of the example. */
async function introduce(): Promise<void> {
  const isEmpty = !editor.file && serializeDesign(editor.doc) === serializeDesign(welcomeDoc());
  const example = isEmpty && (await files.openExample());
  showTour({ storage: browserLocal, example, onDone: () => void tools.firstStart() });
}

// ------------------------------------------------------------ views

const texts = createTranslationsView(editor, $("#texts-body"), $("#texts-summary"), { toast, jump, preview: (language) => preview.openIn(language) });
const requirementsPanel = $("#requirements-panel");
const pickIcon = (ref: IconRef): void => insertion.icon(ref);

views.add(
  { id: "docs", panel: $("#docs-panel"), show: () => docs.show() },
  { id: "live", panel: $("#live-panel"), show: () => live.show() },
  createCodeView(editor),
  createJsonFormsView(editor, () => {
    showCanvas();
    camera.fitDesign();
  }),
  createEguiView(editor, showCanvas),
  { id: "tokens", panel: $("#tokens-panel"), render: () => containsFocus($("#tokens-list")) || renderTokens(editor, $("#tokens-list")) },
  { id: "overview", panel: $("#overview-panel"), render: () => renderOverview(editor, $("#overview-body"), jump) },
  {
    id: "checks",
    panel: $("#checks-panel"),
    render: () => renderChecks(editor, $("#checks-body"), checks.findings, { jump, ...(editor.readOnly ? {} : { fix: fixFindings }) }),
  },
  { id: "texts", panel: $("#texts-panel"), render: () => texts.render() },
  { id: "icons", panel: $("#icons-panel"), render: () => renderIconBrowser(editor, $("#icons-body"), { onPick: pickIcon }) },
  {
    id: "screens",
    panel: $("#screens-panel"),
    render: () =>
      renderScreens(
        editor,
        $("#screens-body"),
        {
          jump,
          copy: copyText,
          exportImages: (frames, name) => exportScreens(editor.doc, editor.look, frames, name),
          download: (name, text) => downloadText(name, text, "application/xml"),
        },
        $("#screens-actions"),
      ),
  },
  {
    id: "requirements",
    panel: requirementsPanel,
    show: () => tracking.show(),
    render: () => {
      if (!(document.activeElement instanceof HTMLInputElement && containsFocus(requirementsPanel))) tracking.render();
    },
  },
  {
    id: "components",
    panel: $("#components-panel"),
    render: createComponentsView(editor, $("#components-body"), {
      jump,
      insert: (name) => {
        showCanvas();
        insertion.copy(name);
      },
      add: insertion.component,
      framework: looks.framework,
    }),
  },
);

// ------------------------------------------------------------ actions

const find = createFindView($("#find-panel"), editor, { toast, jump });

const actions: Actions = {
  newDesign: localFiles.create,
  openFile: localFiles.pick,
  openProjects: files.openList,
  save: localFiles.save,
  exportDocument: () => openDocumentDialog(editor, { toast, installLatex: tools.forDocuments }),
  shareLink: (isForReview) => void shareLink(editor.doc, { review: isForReview }),
  shareOnNetwork: () => void shareOnLocalNetwork(editor.doc),
  push: () => {
    if (editor.file) void files.git.push(editor.file.project);
  },
  compareWithSaved: () => void comparisons.withSaved(),
  compareWithCode: () => void codeScreens.compare(),
  find: (mode) => find.open(mode),
  search: () => openPalette(),
  togglePanels: sidePanels.toggle,
  preview: openPreview,
  previewFrom: (id) => {
    editor.select([id]);
    openPreview();
  },
  previewAt: (size) => preview.pickViewport(size),
  fitDesign: camera.fitDesign,
  fitSelection: camera.fitSelection,
  jump,
  newScreen: () => {
    let id = "";
    editor.update((doc) => {
      id = addScreen(doc)?.id ?? "";
    });
    jump(id);
  },
  cut: () => {
    clipboard.copySelection();
    deleteSelection(editor);
  },
  copy: clipboard.copySelection,
  paste: (at) => void clipboard.pasteSelection(at),
  copyImage: () => copyLayersImage(editor.doc, editor.look, editor.selectedIds()),
  exportImage: () => {
    const [id] = editor.selectedIds();
    exportLayersImage(editor.doc, editor.look, editor.selectedIds(), findNode(editor.doc.root, id)?.name ?? editor.doc.name);
  },
  copyStyle: clipboard.copyStyle,
  pasteStyle: clipboard.pasteStyle,
  toggleAccessibilityPreview: () => accessibility.toggle(),
  lockSelection: () => {
    const changed = setSelectionLocked(editor, true);
    toast(changed > 0 ? m.toast_layers_locked({ count: changed }) : m.toast_select_to_lock(), changed > 0 ? "success" : "warning");
  },
  unlockAll: () => {
    const changed = unlockAllLayers(editor);
    toast(changed > 0 ? m.toast_layers_unlocked({ count: changed }) : m.toast_no_locked(), changed > 0 ? "success" : "info");
  },
  hideOthers: () => {
    const changed = hideOtherSelection(editor);
    toast(changed > 0 ? m.toast_hid_others() : m.toast_select_hide_others(), changed > 0 ? "success" : "warning");
  },
  showAll: () => {
    const changed = showAllLayersAction(editor);
    toast(changed > 0 ? m.toast_showed_hidden({ count: changed }) : m.toast_all_visible(), "success");
  },
  shareOptions: () => openShareOptions(editor),
  tagForAgent: agent.tagSelection,
  linkRequirement: sidePanels.linkRequirement,
  makeComponent: insertion.makeComponent,
  insertCopy: insertion.copy,
  insertComponent: insertion.component,
  importSvg: insertion.pickSvg,
  addGuide: rulers.addGuide,
  clearGuides: rulers.clearGuides,
  openTheme: themePanel.open,
  docs: openDocs,
  welcomeTour: () => void replayIntro(),
  get whatsNew() {
    return newsAction();
  },
  get update() {
    return updates?.open ?? null;
  },
  resetFeatureHints: () => {
    featureHints.reset();
    showCanvas();
    toast(m.toast_hints_reset(), "success");
  },
};

const openPalette = createPalette($<HTMLDialogElement>("#palette"), () => collectCommands(editor, actions, views, looks.framework()));
const paletteButton = $<HTMLButtonElement>("#palette-open");
paletteButton.title = `${m.search_commands()} (${keys("K")})`;
paletteButton.addEventListener("click", openPalette);

const menus = createMenus(editor, actions, views, sidePanels.areShown);
attachInteractions(editor, viewport, {
  focusAgent: agent.open,
  tag: actions.tagForAgent,
  save: actions.save,
  open: actions.openFile,
  openDesign: (file) => void localFiles.open(file),
  shortcuts: () => openDocs("shortcuts"),
  preview: actions.preview,
  fit: actions.fitDesign,
  fitSelection: actions.fitSelection,
  palette: openPalette,
  find: () => actions.find(),
  component: actions.makeComponent,
  togglePanels: actions.togglePanels,
  contextMenu: menus.canvas,
  toast,
  zoomIn: camera.zoomIn,
  zoomOut: camera.zoomOut,
  navigate: toScreen,
  copyStyle: actions.copyStyle,
  pasteStyle: actions.pasteStyle,
  showTab: (index) => document.querySelectorAll<HTMLButtonElement>("#tabs .tab")[index]?.click(),
  leaveView: () => {
    if (views.isOpen("settings") || views.isOpen("docs") || views.isOpen("checks")) showCanvas();
  },
  focusToast,
});
attachContextMenu($("#layers-list"), (place) => {
  const row = place ? (place.target as HTMLElement).closest<HTMLElement>(".layer-row") : $("#layers-list").querySelector<HTMLElement>(".layer-row.selected");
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
attachRegions();
createSheets();
attachHover(editor, viewport, render);

window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeDrawers();
  if (themePanel.isOpen()) themePanel.close();
  else if (preview.isOpen()) preview.close();
  else if (accessibility.isOpen()) accessibility.close();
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

// ------------------------------------------------------------ painting and keeping

/** Paints at once, not in the next frame: entering a text and focusing a new layer need the page to be current. */
function render(): void {
  renderCanvas(canvas, editor.doc, editor.layout(), editor.view, {
    selection: editor.selectedIds(),
    hoverId: editor.hoverId,
    marquee: editor.marquee,
    editingId: editor.editingId,
    editingTitleId: editor.titleEditingId,
    readOnly: editor.readOnly,
    comments: editor.comments,
    showComments: editor.showComments,
    guides: editor.guides,
    measurements: editor.measurements,
    dragReadout: editor.dragReadout,
    rulerGuides: editor.doc.guides,
    cropId: editor.cropId,
    drop: editor.drop,
    tags: editor.tags,
    focusRings: editor.accessibilityPreview ? focusRings(focusStops(editor.doc, editor.layout())) : undefined,
    revision: editor.docRevision,
    changedRoots: editor.changedRoots,
    look: editor.look,
  });
  linking.render();
  renderTool();
  selectionToolbar.render();
  accessibility.render();
  sidePanels.render();
  largeFile.render();
  // What shows the whole document waits for the end of a drag.
  if (!editor.isPending()) {
    renderComments();
    find.render();
    views.render();
  }
  if (preview.isOpen() || themePanel.isOpen()) preview.render();
  historyPanel.render();
  checks.renderButton();
  renderTopBar();
  saveStatus?.render();
}

editor.onChange(render);
icons.onChange(render);
let saveStatus: { render(): void } | null = null;
const autoSave = createAutoSave(editor, session, preferences.get, historyPanel.snapshotTaken, () => saveStatus?.render());
saveStatus = createSaveStatus(editor, session, () => autoSave.status());
window.addEventListener("beforeunload", (event) => {
  // The browser keeps the design; only one it could not hold would be lost.
  if (!autoSave.isKeptInBrowser() && session.isDirty()) event.preventDefault();
});

updates = createUpdates(preferences, { changed: () => settings.render(), keepDesign: () => autoSave.keepNow() });
if (updates) settings.render();

void loadOwnFont().then(fontChanged);
void document.fonts.ready.then(fontChanged);
installTooltips(document, window);
render();
camera.fitDesign();
registerApp();
const isFirstRun = !isReview && shouldShowTour(browserLocal);
if (isFirstRun) void introduce();
else void tools.firstStart();
const sharedParams = new URLSearchParams(location.search);
const sharedViewport = sharedParams.get("viewport");
if (sharedViewport) preview.setViewport(sharedViewport);
if (sharedParams.get("play") === "1") preview.open();
if (!isReview) {
  void readNews().then((found) => {
    news = found;
    if (news) greetWithNews(news, { ...whatsNewOptions, firstRun: isFirstRun });
  });
}
