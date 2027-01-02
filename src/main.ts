// Boots the editor: creates the parts of the app and connects them. Each part
// lives in src/app/ and says at its top what it is for.

import { applyLanguageToDocument } from "./app/base/i18n.ts";
import { $, isReview } from "./app/base/page.ts";
import { browserLocal, startEditor } from "./app/base/storage.ts";
import { toast } from "./app/base/toast.ts";
import { createClipboard } from "./app/commands/clipboard.ts";
import { createCommandSearch } from "./app/commands/command-search.ts";
import { createInsertion } from "./app/commands/insertion.ts";
import { createLinking } from "./app/commands/linking.ts";
import { createMenus } from "./app/commands/menus.ts";
import { createCodeScreens } from "./app/files/code-screens.ts";
import { createComparisons } from "./app/files/comparisons.ts";
import { createFiles } from "./app/files/files.ts";
import { createKeeping } from "./app/files/keeping.ts";
import { createLargeFileNotice } from "./app/files/large-file.ts";
import { createProjectFiles } from "./app/files/project-files.ts";
import { createFeatureHints } from "./app/greetings/feature-hints.ts";
import { isFeatureHint } from "./app/greetings/hint-texts.ts";
import { createNews } from "./app/greetings/news.ts";
import { createUpdates, type Updates } from "./app/greetings/updates.ts";
import { createAccessibilityPreview } from "./app/panels/accessibility-preview.ts";
import { createAgentPanel } from "./app/panels/agent-panel.ts";
import { createChecks } from "./app/panels/checks.ts";
import { createCommentsPanel } from "./app/panels/comments-panel.ts";
import { createDocsPanel } from "./app/panels/docs-panel.ts";
import { createHistoryPanel } from "./app/panels/history-panel.ts";
import { createLayerFindings } from "./app/panels/layer-findings.ts";
import { createLiveView } from "./app/panels/live-view.ts";
import { createPreviewMode } from "./app/panels/preview-mode.ts";
import { createSettingsPanel } from "./app/panels/settings-panel.ts";
import { createThemePanel } from "./app/panels/theme-panel.ts";
import { createTrackingPanel } from "./app/panels/tracking-panel.ts";
import { createLooks } from "./app/settings/look.ts";
import { createPreferences } from "./app/settings/preferences.ts";
import { createTheme, loadStartTheme } from "./app/settings/theme.ts";
import { createToolsSetup } from "./app/settings/tools-setup.ts";
import { createCamera } from "./app/shell/camera.ts";
import { createDrawers } from "./app/shell/drawers.ts";
import { attachHover } from "./app/shell/hover.ts";
import { createNavigation } from "./app/shell/navigation.ts";
import { attachRegions } from "./app/shell/regions.ts";
import { createRulers } from "./app/shell/rulers.ts";
import { createSelectionToolbar } from "./app/shell/selection-toolbar.ts";
import { createSheets } from "./app/shell/sheets.ts";
import { localizeShell } from "./app/shell/shell-i18n.ts";
import { createSidePanels } from "./app/shell/side-panels.ts";
import { createToolbar } from "./app/shell/toolbar.ts";
import { createTopBar } from "./app/shell/top-bar.ts";
import { createViews } from "./app/shell/views.ts";
import { createActions } from "./app/start/actions.ts";
import { connectEvents } from "./app/start/events.ts";
import { greet, replayTour } from "./app/start/first-start.ts";
import { createPainting } from "./app/start/painting.ts";
import type { Parts } from "./app/start/parts.ts";
import { addViews } from "./app/start/views.ts";
import type { CanvasRefs } from "./canvas/canvas.ts";
import { loadDevices } from "./core/design/devices.ts";
import { loadOwnFont } from "./core/design/fonts.ts";
import { icons } from "./core/icons/icons.ts";
import { createFindView } from "./features/find/find-view.ts";
import { loadIconBrowserState } from "./features/icons/icon-browser-state.ts";
import { registerApp } from "./platform/app-shell.ts";
import { showPageGlyphs } from "./ui/glyphs.ts";
import { installTooltips } from "./ui/tooltip.ts";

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
    if (isFeatureHint(tab)) featureHints.visit(tab);
    else featureHints.close();
  },
);
const camera = createCamera(editor, viewport);
const navigation = createNavigation(editor, camera, views);
const { jump } = navigation;
const looks = createLooks(editor, views);
const accessibility = createAccessibilityPreview(editor, stage, jump);
const rulers = createRulers(editor, camera, canvas.overlay);
const renderTool = createToolbar(editor, viewport);
const renderTopBar = createTopBar(editor, camera);
const findings = createLayerFindings(editor, () => checks.known());
const sidePanels = createSidePanels(editor, stage, () => ({ framework: looks.framework(), ...findings.forInspector() }));
const largeFile = createLargeFileNotice(editor, stage, { hidePanels: sidePanels.hide, focusLayers: sidePanels.filterLayers }, { storage: browserLocal });
const renderComments = createCommentsPanel(editor, viewport, canvas.overlay);
const historyPanel = createHistoryPanel(editor);
const checks = createChecks(editor, sidePanels.render);
const clipboard = createClipboard(editor, viewport);
const selectionToolbar = createSelectionToolbar(editor, viewport);
const insertion = createInsertion(editor, camera, views);

// ------------------------------------------------------------ settings, theme and preview

const preferences = createPreferences(editor, stage, {
  changed(now, before) {
    if (now.autoSave !== before.autoSave || now.autoSaveInterval !== before.autoSaveInterval) keeping.replan();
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
  toggled: (isOpen) => (isOpen ? featureHints.visit("preview") : featureHints.close("preview")),
});
const openDocs = createDocsPanel(views);
const news = createNews(browserLocal, () => openDocs("changelog"));

/** Texts can have another width now. */
const fontChanged = (): void => {
  editor.emit();
  render();
};

let updates: Updates | null = null;
const settings = createSettingsPanel(editor, views, preferences, looks, {
  links: () => ({
    docs: () => openDocs(),
    changelog: () => openDocs("changelog"),
    shortcuts: () => openDocs("shortcuts"),
    tour: () => void replayTour(projectFiles),
    whatsNew: news.show ?? undefined,
  }),
  theme: () => ({
    mode: theme.state().mode,
    set: theme.setMode,
    customize: () => {
      views.open("canvas");
      if (theme.state().mode !== "custom") theme.setMode("custom");
      themePanel.open();
    },
  }),
  setProjectLook: (project, look) => void projectFiles.projects.setLook(project, look),
  frameworkSelect: (project) => projectFiles.projects.frameworkSelect(project),
  gitRow: (project) => projectFiles.git.row(project),
  atlassian: () => tracking.settings(),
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
const tracking = createTrackingPanel(editor, views, {
  jump,
  linkOnCanvas: linking.start,
  play: (story) => preview.playStory(story),
  record: (story) => preview.recordStory(story),
  connectionChanged: () => settings.render(),
});
const comparisons = createComparisons(editor);
const tools = createToolsSetup();
const codeOptions = () => ({ lang: preferences.get().codeLanguage, ...preview.deviceSize() });
const projectFiles = createProjectFiles(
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
const { session } = projectFiles;
const codeScreens = createCodeScreens(editor, camera, views, { options: codeOptions, opened: () => session.check(), compare: comparisons.withOpen });
const files = createFiles(editor, session, camera, views);
const agent = createAgentPanel(editor, session, preferences, jump);
const find = createFindView($("#find-panel"), editor, { toast, jump });

// ------------------------------------------------------------ actions, views and events

const parts: Parts = {
  editor,
  viewport,
  views,
  camera,
  navigation,
  looks,
  closeDrawers,
  sidePanels,
  rulers,
  accessibility,
  checks,
  findings,
  clipboard,
  insertion,
  themePanel,
  preview,
  openPreview,
  openDocs,
  live,
  tools,
  comparisons,
  codeScreens,
  projectFiles,
  files,
  agent,
  find,
  featureHints,
  news,
  updates: () => updates,
  replayTour: () => void replayTour(projectFiles),
};
addViews(parts);
const actions = createActions(parts, () => openSearch());
const openSearch = createCommandSearch(editor, actions, views, looks);
connectEvents(parts, actions, createMenus(editor, actions, views, sidePanels.areShown));
attachRegions();
createSheets();

// ------------------------------------------------------------ painting and keeping

const render = createPainting(editor, canvas, {
  following: [linking.render, renderTool, selectionToolbar.render, accessibility.render, sidePanels.render, largeFile.render],
  resting: [renderComments, find.render, views.render],
  last: [
    () => {
      if (preview.isOpen() || themePanel.isOpen()) preview.render();
    },
    historyPanel.render,
    checks.renderButton,
    renderTopBar,
    () => keeping.renderStatus(),
  ],
});
attachHover(editor, viewport, render);
editor.onChange(render);
icons.onChange(render);
const keeping = createKeeping(editor, session, preferences, historyPanel.snapshotTaken);
updates = createUpdates(preferences, { changed: () => settings.render(), keepDesign: keeping.keepNow });
if (updates) settings.render();

void loadOwnFont().then(fontChanged);
void document.fonts.ready.then(fontChanged);
installTooltips(document, window);
render();
camera.fitDesign();
registerApp();
greet(parts);
