// Boots the editor: builds the toolbar, wires panels, the agent chat, the
// code/tokens drawers and the render loop.

import type { DesignDoc, DesignNode, IconRef, JsonFormsElement } from "./model.ts";
import { createDoc, createNode, findNode, newCommentId, walkNodes } from "./model.ts";
import { Editor, type Tool } from "./state.ts";
import { fitBounds, hitTest, type Bounds } from "./layout.ts";
import { renderCanvas, screenToWorld, type CanvasRefs } from "./canvas.ts";
import {
  attachInteractions,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  pasteIntoEditor,
  pickLayer,
  importImageFile,
  reorder,
  ungroupSelection,
  zoomAt,
} from "./interaction.ts";
import { copyLayers } from "./clipboard.ts";
import { boxOf } from "./snap.ts";
import { dropPlace, moveInto } from "./structure.ts";
import { designChecks, type CheckFinding } from "./checks.ts";
import type { Command } from "./commands.ts";
import { createMenu, type MenuItem } from "./menu.ts";
import { createPalette } from "./palette.ts";
import { parseDesign, serializeDesign } from "./format.ts";
import { parseWithLibraries } from "./library.ts";
import { runAgent } from "./agent.ts";
import { applyAgentChanges, diffDocuments, type AgentChange } from "./agent-diff.ts";
import {
  expandLayer,
  listedLayers,
  renderChecks,
  renderComments,
  renderInspector,
  renderLayers,
  renderOverview,
  renderScreens,
  renderTokens,
  setLayerFilter,
  syncInspectorGeometry,
} from "./panels.ts";
import { exportJsonForms, exportJsonFormsBundle, importJsonForms, jsonformsIssues, parseDataSchema, parseUiSchema, readJsonFormsBundle } from "./jsonforms.ts";
import { messagesToJson, messagesToProperties, parseMessagesJson } from "./i18n.ts";
import { addScreen, findScreenFrame, rootFrameOf, screenIdOf, screenStateOf } from "./flow.ts";
import { browserLineCounter, createPreview } from "./preview.ts";
import { VIEWPORTS } from "./viewport.ts";
import { applyTheme, defaultTheme, isDark, loadTheme, parseThemeJson, saveTheme, themeJson, THEME_COLORS, type ThemeMode, type ThemeState } from "./theme.ts";
import { createDocsView } from "./docs.ts";
import { createLiveView } from "./live.ts";
import { createProjectsView, drawCodeScreens, readProjectFile, setProjectFramework, type CodeDesign, type ProjectInfo } from "./projects.ts";
import { createFileSession, storedFile } from "./file-session.ts";
import { createCompareView } from "./compare-view.ts";
import { applyLayerChange, compareDesigns, placeBeside, takeScreen } from "./compare.ts";
import { createFindView } from "./find-view.ts";
import { attachLayerDrag } from "./layer-drag.ts";
import { captureIntoDesign } from "./live-capture.ts";
import { pageMockImage } from "./live-shot.ts";
import { CODE_SCREENS, createSettingsView, loadSettings, parseScreen, saveSettings, type Settings } from "./settings.ts";
import {
  countOverrides,
  createComponent,
  detachCopy,
  dissolveComponent,
  insertCopy,
  insertKitComponent,
  renderComponents,
  resetCopy,
  selectedCopy,
} from "./component-view.ts";
import { componentObstacle, mastersOf } from "./instances.ts";
import { ask } from "./dialog.ts";
import { exportEgui, importEgui } from "./egui.ts";
import { renderMarkdown } from "./markdown.ts";
import { renderMermaid } from "./mermaid.ts";
import { renderMockImage, type MockImage } from "./export-image.ts";
import {
  componentsFor,
  componentLabel,
  frameworkLabel,
  isFramework,
  LOOKS,
  missingComponents,
  missingSummary,
  type ComponentId,
  type Framework,
  type Look,
} from "./components.ts";
import { welcomeDoc } from "./welcome.ts";
import { createDesignStorage, indexedDbKeyValue, safeLocalStorage } from "./design-storage.ts";
import { createRecoveryStore, type RecoverySnapshot } from "./recovery.ts";
import { icons } from "./icons.ts";
import { addRulerGuide, moveRulerGuide, removeRulerGuide } from "./measurements.ts";
import { importSvgIntoDoc, parseSvgLayers } from "./svg-import.ts";
import { loadIconBrowserState, renderIconBrowser, showIconInBrowser } from "./icon-browser.ts";
import { isLoopbackHostname } from "./live-protocol.ts";
import { preferredShareUrl, type ServerNetworkInfo } from "./network.ts";
import { installTooltips } from "./tooltip.ts";
import { maybeShowTour, showTour } from "./tour.ts";

const $ = <T extends HTMLElement>(selector: string): T => {
  const node = document.querySelector(selector);
  if (!node) throw new Error(`missing element ${selector}`);
  return node as T;
};

// ------------------------------------------------------------ persistence

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(encoded: string): Uint8Array<ArrayBuffer> {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}

const reviewMode = new URLSearchParams(location.search).get("view") === "review";

const browserLocal = safeLocalStorage();
const browserDatabase = (() => {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDbKeyValue(indexedDB);
  } catch {
    return null;
  }
})();
function readLocal(key: string): string | null {
  try {
    return browserLocal?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function writeLocal(key: string, value: string): void {
  try {
    browserLocal?.setItem(key, value);
  } catch {
    // Storage may be full or unavailable; the choice still applies this session.
  }
}
const designStorage = createDesignStorage({ local: browserLocal, backend: browserDatabase });
const recoveryStore = createRecoveryStore({ local: browserLocal, backend: browserDatabase, limit: 6, intervalMs: 120_000 });

interface InitialDesign {
  doc: DesignDoc;
  saved: string | null;
}

async function loadInitialDoc(): Promise<InitialDesign> {
  const hash = location.hash.slice(1);
  if (hash.startsWith("design=")) {
    try {
      return { doc: parseDesign(await gunzip(base64UrlDecode(hash.slice("design=".length)))), saved: null };
    } catch {
      // fall through to the saved design
    }
  }
  const stored = await designStorage.load();
  if (stored.text) {
    try {
      return { doc: parseDesign(stored.text), saved: stored.text };
    } catch {
      // fall through to the welcome design
    }
  }
  return { doc: welcomeDoc(), saved: null };
}

const initialDesign = await loadInitialDoc();
const editor = new Editor(initialDesign.doc);
editor.readOnly = reviewMode;

async function parseInProject(project: string, path: string, text: string): Promise<DesignDoc> {
  return parseWithLibraries(text, path, async (relative) => {
    try {
      return (await readProjectFile(project, relative)).text;
    } catch {
      return null;
    }
  });
}

// A shared link opens somebody's design, not the project file that was open here.
if (!reviewMode && !location.hash.startsWith("#design=")) {
  editor.file = storedFile(browserLocal ?? { getItem: () => null });
  const saved = initialDesign.saved;
  if (editor.file && saved && /^\s*use\s+"/m.test(saved)) {
    try {
      editor.doc = await parseInProject(editor.file.project, editor.file.path, saved);
    } catch {
      // Keep the parsed browser copy when the workspace is not reachable.
    }
  }
}

// ------------------------------------------------------------ elements

const stage = $<HTMLElement>("#stage");
stage.dataset.view = "canvas";
if (reviewMode) stage.classList.add("review");
const viewport = $<HTMLElement>("#viewport");
const refs: CanvasRefs = { viewport, world: $<HTMLElement>("#world"), overlay: $<HTMLElement>("#overlay") };
const layersList = $<HTMLElement>("#layers-list");
const leftPanel = $<HTMLElement>("#left-panel");
const tokensList = $<HTMLElement>("#tokens-list");
const inspector = $<HTMLElement>("#inspector");
const commentsPanel = $<HTMLElement>("#comments-panel");
const toolbar = $<HTMLElement>("#toolbar");
const zoomLabel = $<HTMLButtonElement>("#zoom-label");
const undoButton = $<HTMLButtonElement>("#undo");
const redoButton = $<HTMLButtonElement>("#redo");
const fileNameInput = $<HTMLInputElement>("#file-name");
const agentPanel = $<HTMLElement>("#agent-panel");
const agentMessages = $<HTMLElement>("#agent-messages");
const agentInput = $<HTMLTextAreaElement>("#agent-input");
const agentForm = $<HTMLFormElement>("#agent-form");
const codePanel = $<HTMLElement>("#code-panel");
const codeInput = $<HTMLTextAreaElement>("#code-input");
const codeError = $<HTMLElement>("#code-error");
const tokensPanel = $<HTMLElement>("#tokens-panel");
const overviewPanel = $<HTMLElement>("#overview-panel");
const overviewBody = $<HTMLElement>("#overview-body");
const overviewSummary = $<HTMLElement>("#overview-summary");
const checksPanel = $<HTMLElement>("#checks-panel");
const checksBody = $<HTMLElement>("#checks-body");
const checksSummary = $<HTMLElement>("#checks-summary");
const screensPanel = $<HTMLElement>("#screens-panel");
const screensBody = $<HTMLElement>("#screens-body");
const screensSummary = $<HTMLElement>("#screens-summary");
const docsPanel = $<HTMLElement>("#docs-panel");
const docsNav = $<HTMLElement>("#docs-nav");
const docsArticle = $<HTMLElement>("#docs-article");
const docsSummary = $<HTMLElement>("#docs-summary");
const docsView = createDocsView(docsNav, docsArticle, docsSummary);
const livePanel = $<HTMLElement>("#live-panel");
const liveView = createLiveView({
  frame: $<HTMLIFrameElement>("#live-frame"),
  form: $<HTMLFormElement>("#live-form"),
  url: $<HTMLInputElement>("#live-url"),
  reload: $<HTMLButtonElement>("#live-reload"),
  pick: $<HTMLButtonElement>("#live-pick"),
  status: $<HTMLElement>("#live-status"),
  hint: $<HTMLElement>("#live-hint"),
  selection: $<HTMLElement>("#live-selection"),
  controls: $<HTMLElement>("#live-controls"),
  overrides: $<HTMLElement>("#live-overrides"),
  copyCss: $<HTMLButtonElement>("#live-copy-css"),
  resetAll: $<HTMLButtonElement>("#live-reset"),
  capture: $<HTMLButtonElement>("#live-capture"),
  captureMenu: $<HTMLButtonElement>("#live-capture-menu"),
  capturePopover: $<HTMLElement>("#live-capture-popover"),
  captureFull: $<HTMLButtonElement>('#live-capture-popover [data-capture="full"]'),
  captureBox: $<HTMLButtonElement>('#live-capture-popover [data-capture="box"]'),
  record: $<HTMLButtonElement>('#live-capture-popover [data-capture="record"]'),
  dots: $<HTMLInputElement>("#live-dots"),
  recording: $<HTMLElement>("#live-recording"),
  boxOverlay: $<HTMLElement>("#live-box-overlay"),
  boxSelection: $<HTMLElement>("#live-box-selection"),
  captured: addCapturedScreen,
  screenshot: (page, area) => {
    const image = pageMockImage(page, editor.doc, area);
    if (!image) {
      toast("There was nothing on the page to capture");
      return;
    }
    const file = `${editor.doc.name || "live"}-${area ? "region" : "screenshot"}`;
    void downloadMockPng(image, file, area ? 2 : 1).then(
      () => toast(`Saved ${file}.png`),
      (error) => toast(`Could not save the screenshot: ${error instanceof Error ? error.message : String(error)}`),
    );
  },
  copy: copyText,
});
const jsonformsPanel = $<HTMLElement>("#jsonforms-panel");
const rustPanel = $<HTMLElement>("#rust-panel");
const rustCode = $<HTMLTextAreaElement>("#rust-code");
const rustError = $<HTMLElement>("#rust-error");
const rustStatus = $<HTMLElement>("#rust-status");
const projectsPanel = $<HTMLElement>("#projects-panel");
const projectsBody = $<HTMLElement>("#projects-body");
const projectsToggle = $<HTMLButtonElement>("#projects-toggle");
const reviewCommentsButton = $<HTMLButtonElement>("#review-comments");
const reviewEditButton = $<HTMLButtonElement>("#review-edit");
const componentsPanel = $<HTMLElement>("#components-panel");
const componentsBody = $<HTMLElement>("#components-body");
const componentsSummary = $<HTMLElement>("#components-summary");
const settingsPanel = $<HTMLElement>("#settings-panel");
const settingsOpenButton = $<HTMLButtonElement>("#settings-open");
const codeOpenButton = $<HTMLButtonElement>("#code-open");
const checksOpenButton = $<HTMLButtonElement>("#checks-open");
const checksBadge = checksOpenButton.querySelector<HTMLElement>(".checks-badge")!;
const projectBadge = $<HTMLButtonElement>("#project-badge");
const iconsPanel = $<HTMLElement>("#icons-panel");
const iconsBody = $<HTMLElement>("#icons-body");
const iconsSummary = $<HTMLElement>("#icons-summary");
const historyButton = $<HTMLButtonElement>("#history-open");
const historyPanel = $<HTMLElement>("#history-panel");
const historyList = $<HTMLElement>("#history-list");
const recoveryList = $<HTMLElement>("#recovery-list");
const jfDataInput = $<HTMLTextAreaElement>("#jf-data-input");
const jfUiInput = $<HTMLTextAreaElement>("#jf-ui-input");
const jfMessagesInput = $<HTMLTextAreaElement>("#jf-messages-input");
const jfIssues = $<HTMLElement>("#jf-issues");
const jfStatus = $<HTMLElement>("#jf-status");
const jfError = $<HTMLElement>("#jf-error");
const themeToggle = $<HTMLButtonElement>("#theme-toggle");
const themePanel = $<HTMLElement>("#theme-panel");
const themeModes = $<HTMLElement>("#theme-modes");
const themeColors = $<HTMLElement>("#theme-colors");
const themeJsonInput = $<HTMLTextAreaElement>("#theme-json");
const themeStatus = $<HTMLElement>("#theme-status");
const commentComposer = $<HTMLFormElement>("#comment-composer");
const commentText = $<HTMLTextAreaElement>("#comment-text");
const commentPreview = $<HTMLElement>("#comment-preview");
const commentsToggle = $<HTMLButtonElement>("#comments-toggle");
const previewRoot = $<HTMLElement>("#preview");
const previewButton = $<HTMLButtonElement>("#preview-open");
const preview = createPreview(
  {
    root: previewRoot,
    stage: $<HTMLElement>("#preview-stage"),
    controls: $<HTMLElement>("#preview-controls"),
    themeControls: $<HTMLElement>("#theme-preview"),
    info: $<HTMLElement>("#preview-info"),
    back: $<HTMLButtonElement>("#preview-back"),
    restart: $<HTMLButtonElement>("#preview-restart"),
    close: $<HTMLButtonElement>("#preview-close"),
  },
  { doc: () => editor.doc, toast, toggled: onPreviewToggled },
);
const toastEl = $<HTMLElement>("#toast");
const fileInput = $<HTMLInputElement>("#file-input");

function viewportCenterWorld(): { x: number; y: number } {
  const rect = viewport.getBoundingClientRect();
  const width = viewport.clientWidth || rect.width || 800;
  const height = viewport.clientHeight || rect.height || 600;
  return screenToWorld(editor.view, width / 2, height / 2);
}

function viewportEventPoint(event: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = viewport.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function importSvgSource(source: string, fileName: string, at?: { x: number; y: number }): void {
  if (!/<svg[\s>]/i.test(source)) {
    toast("That file is not an SVG");
    return;
  }
  const base = fileName.replace(/\.[^.]+$/, "") || "SVG";
  const parsed = parseSvgLayers(source, { name: base });
  const point = at ?? viewportCenterWorld();
  const x = Math.round(point.x - parsed.width / 2);
  const y = Math.round(point.y - parsed.height / 2);
  if (parsed.fallback || !parsed.frame) {
    let ids: string[] = [];
    editor.update((doc) => {
      ids = importSvgIntoDoc(doc, source, { name: base, x, y, width: parsed.width, height: parsed.height }).ids;
    });
    if (ids.length > 0) editor.select(ids);
    toast("That SVG uses gradients, clip paths or other features Slate cannot edit yet - added it as an image");
    return;
  }
  const frame = parsed.frame;
  frame.x = x;
  frame.y = y;
  editor.update((doc) => {
    doc.root.push(frame);
    const place = dropPlace(doc, editor.layout(), [frame.id], point.x, point.y);
    if (place.parentId !== null || place.index !== undefined) moveInto(doc, [frame.id], place);
  });
  editor.select([frame.id]);
  toast(`Imported ${base} as editable layers`);
}

const svgInput = document.createElement("input");
svgInput.type = "file";
svgInput.accept = ".svg,image/svg+xml";
svgInput.className = "sr-only";
svgInput.setAttribute("aria-label", "Import an SVG as layers");
svgInput.addEventListener("change", async () => {
  const file = svgInput.files?.[0];
  if (!file) return;
  try {
    const source = typeof file.text === "function" ? await file.text() : new TextDecoder().decode(await file.arrayBuffer());
    importSvgSource(source, file.name);
  } catch (error) {
    toast(`Could not read that SVG: ${error instanceof Error ? error.message : String(error)}`);
  }
  svgInput.value = "";
});
document.body.appendChild(svgInput);

function addGuideAtCenter(axis: "x" | "y"): void {
  const center = viewportCenterWorld();
  const at = axis === "x" ? center.x : center.y;
  editor.update(
    (doc) => {
      addRulerGuide(doc, axis, Math.round(at));
    },
    axis === "x" ? "Add vertical guide" : "Add horizontal guide",
  );
}

function bindRuler(element: HTMLElement, axis: "x" | "y"): void {
  element.addEventListener("pointerdown", (event) => {
    if (editor.readOnly || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const start = viewportEventPoint(event);
    const world = screenToWorld(editor.view, start.x, start.y);
    const label = axis === "x" ? "Add vertical guide" : "Add horizontal guide";
    editor.beginHistory(label);
    const guide = addRulerGuide(editor.doc, axis, axis === "x" ? world.x : world.y);
    editor.touchDoc();
    const move = (moveEvent: PointerEvent): void => {
      const p = viewportEventPoint(moveEvent);
      const point = screenToWorld(editor.view, p.x, p.y);
      if (moveRulerGuide(editor.doc, guide.id, axis === "x" ? point.x : point.y)) editor.touchDoc();
    };
    const up = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      editor.commitHistory(label);
      editor.touchDoc();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
}

const countLines = browserLineCounter();

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
/** A shortcut as the user's keyboard labels it. */
const keys = (key: string, shift = false): string => (isMac ? `${shift ? "⇧" : ""}⌘${key}` : `Ctrl+${shift ? "Shift+" : ""}${key}`);

const containsFocus = (element: HTMLElement): boolean => element.contains(document.activeElement);

// ------------------------------------------------------------ render loop

function scheduleRender(): void {
  // Synchronous on purpose: unchanged parts are skipped, and interactions (entering
  // text edit, focusing a fresh element) depend on the DOM being current.
  render();
}

function render(): void {
  renderCanvas(refs, editor.doc, editor.layout(), editor.view, {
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
    revision: editor.docRevision,
    changedRoots: editor.changedRoots,
  });
  renderTool();

  // While a drag is in progress only the canvas and the position fields follow it;
  // panels that rebuild the whole document wait for the release.
  if (!editor.isPending()) {
    if (!containsFocus(layersList)) renderLayers(editor, layersList);
    if (!tokensPanel.classList.contains("hidden") && !containsFocus(tokensList)) renderTokens(editor, tokensList);
    if (!commentsPanel.classList.contains("hidden")) renderComments(editor, commentsPanel);
    if (!checksPanel.classList.contains("hidden")) showChecks();
    if (!componentsPanel.classList.contains("hidden")) showComponents();
    findView.render();
    if (!overviewPanel.classList.contains("hidden")) renderOverview(editor, overviewBody, overviewSummary, jumpToNode);
    if (!screensPanel.classList.contains("hidden")) renderScreens(editor, screensBody, screensSummary, jumpToNode, copyText, exportScreenImage);
    if (!iconsPanel.classList.contains("hidden")) renderIconBrowser(editor, iconsBody, iconsSummary, { onPick: pickIcon });
  }
  if (editor.isPending()) syncInspectorGeometry(editor, inspector);
  else if (!containsFocus(inspector)) renderInspector(editor, inspector, activeFramework());
  if (preview.isOpen() || !themePanel.classList.contains("hidden")) preview.render();

  if (!historyPanel.classList.contains("hidden")) renderHistoryList();
  updateChecksButton();
  const zoomText = `${Math.round(editor.view.zoom * 100)}%`;
  if (zoomLabel.textContent !== zoomText) zoomLabel.textContent = zoomText;
  const canUndo = editor.canUndo();
  if (undoButton.disabled === canUndo) undoButton.disabled = !canUndo;
  const canRedo = editor.canRedo();
  if (redoButton.disabled === canRedo) redoButton.disabled = !canRedo;
  if (document.activeElement !== fileNameInput) {
    const fileName = `${editor.doc.name || "untitled"}.slate`;
    if (fileNameInput.value !== fileName) fileNameInput.value = fileName;
  }
}

let shownTool: Tool | null = null;
function renderTool(): void {
  if (shownTool === editor.tool) return;
  viewport.classList.remove(`tool-${shownTool}`);
  viewport.classList.add(`tool-${editor.tool}`);
  shownTool = editor.tool;
  for (const button of toolbar.querySelectorAll<HTMLElement>(".tool-btn")) {
    button.classList.toggle("active", button.dataset.tool === editor.tool);
  }
}

let checksRevision = -1;
let checksCache: CheckFinding[] = [];
let checksErrors = 0;
let checksWarnings = 0;
let checksButtonKey = "";

function currentChecks(): CheckFinding[] {
  // Panels wait for the drag release; the checks badge follows the same rule
  // instead of fitting every viewport on each pointer move.
  if (editor.isPending() && checksRevision !== -1) return checksCache;
  if (checksRevision !== editor.docRevision) {
    checksRevision = editor.docRevision;
    checksCache = designChecks(editor.doc, countLines, editor.layout());
    checksErrors = checksCache.filter((finding) => finding.severity === "error").length;
    checksWarnings = checksCache.length - checksErrors;
  }
  return checksCache;
}

function showChecks(): void {
  renderChecks(editor, checksBody, checksSummary, currentChecks, jumpToNode);
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Keeps the corner button's colour, symbol and count in step with the design checks. */
function updateChecksButton(): void {
  const findings = currentChecks();
  const errors = checksErrors;
  const warnings = checksWarnings;
  const status = errors > 0 ? "errors" : warnings > 0 ? "warnings" : "ok";
  const summary = errors === 0 && warnings === 0 ? "no problems" : `${plural(errors, "error", "errors")}, ${plural(warnings, "warning", "warnings")}`;
  const key = `${status}|${findings.length}|${summary}`;
  if (key === checksButtonKey) return;
  checksButtonKey = key;
  checksOpenButton.dataset.status = status;
  checksOpenButton.dataset.count = String(findings.length);
  checksBadge.textContent = findings.length > 99 ? "99+" : String(findings.length);
  checksOpenButton.setAttribute("aria-label", `Checks: ${summary}`);
  checksOpenButton.title = `Checks: ${summary}`;
}

let storageWarned = false;
let storageQueue: Promise<void> = Promise.resolve();
/** Keeps the design in IndexedDB (localStorage fallback), so a reload brings it back. */
function keepInBrowser(text: string): void {
  storageQueue = storageQueue.then(async () => {
    try {
      await designStorage.save(text);
      storageWarned = false;
    } catch {
      if (!storageWarned) toast("This design is too big to keep in the browser - save it to a project or a file");
      storageWarned = true;
    }
  });
}

let saveTimer = 0;
let autoSaveTimer = 0;
let savedRevision = editor.docRevision;
editor.onChange(() => {
  scheduleRender();
  if (savedRevision === editor.docRevision) return;
  savedRevision = editor.docRevision;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const text = serializeDesign(editor.doc);
    keepInBrowser(text);
    session.check(text);
    const active = editor.history().find((item) => item.current)?.label;
    void recoveryStore.record(text, { name: editor.doc.name, label: active && active !== "Start" ? active : "Autosave" }).then((saved) => {
      if (saved && !historyPanel.classList.contains("hidden")) void loadRecoveryList();
    });
    window.clearTimeout(autoSaveTimer);
    if (settings.autoSave && session.isDirty()) autoSaveTimer = window.setTimeout(() => void session.save(), settings.autoSaveInterval * 1000);
  }, 400);
});

// The icon catalogs load asynchronously; a new icon or set repaints the view.
icons.onChange(() => scheduleRender());
loadIconBrowserState();

// ------------------------------------------------------------ toolbar

const ICONS: Record<string, string> = {
  select: '<path d="M4 2.5l8.5 7.2-3.8.5 2.1 4.3-1.8.9-2.1-4.3L4 14z"/>',
  hand: '<path d="M5.5 10V5.2a1.1 1.1 0 0 1 2.2 0v4M7.7 9V3.6a1.1 1.1 0 0 1 2.2 0V9M9.9 9V4.8a1.1 1.1 0 0 1 2.2 0v6.4c0 2.4-1.9 4.3-4.3 4.3-1.5 0-2.6-.6-3.4-2l-1.2-2.3a1.1 1.1 0 0 1 1.9-1.1l1 1.6"/>',
  frame: '<rect x="4.5" y="4.5" width="7" height="7" rx="1.2"/><path d="M6 2.5v2M10 2.5v2M6 11.5v2M10 11.5v2M2.5 6h2M2.5 10h2M11.5 6h2M11.5 10h2"/>',
  rect: '<rect x="3" y="4" width="10" height="8" rx="1.8"/>',
  ellipse: '<circle cx="8" cy="8" r="5.2"/>',
  text: '<path d="M3.2 3.5h9.6M8 3.5v9M5.6 12.5h4.8"/>',
  icon: '<path d="M8 2.3l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.5l-3.6 1.9.7-4-2.9-2.8 4-.6z"/>',
  image: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><circle cx="6" cy="6.4" r="1.1"/><path d="M3.5 11l3-2.6 2.2 1.9 1.6-1.4 2.2 2.1"/>',
  comment: '<path d="M3 4.2h10v6.2H7.2L4.4 12.8v-2.4H3z"/>',
};

const TOOLS: Array<{ tool: Tool; label: string; shortcut: string }> = [
  { tool: "select", label: "Select", shortcut: "V" },
  { tool: "hand", label: "Pan", shortcut: "H" },
  { tool: "frame", label: "Frame", shortcut: "F" },
  { tool: "rect", label: "Rectangle", shortcut: "R" },
  { tool: "ellipse", label: "Ellipse", shortcut: "O" },
  { tool: "text", label: "Text", shortcut: "T" },
  { tool: "icon", label: "Icon", shortcut: "I" },
  { tool: "image", label: "Image", shortcut: "M" },
  { tool: "comment", label: "Comment", shortcut: "C" },
];

for (const [index, entry] of TOOLS.entries()) {
  if (index === 2) {
    const separator = document.createElement("div");
    separator.className = "tool-sep";
    toolbar.appendChild(separator);
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tool-btn";
  button.dataset.tool = entry.tool;
  button.title = `${entry.label} (${entry.shortcut})`;
  button.setAttribute("aria-label", entry.label);
  button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[entry.tool]}</svg>`;
  button.addEventListener("click", () => {
    editor.tool = entry.tool;
    editor.emit();
  });
  button.classList.toggle("active", entry.tool === editor.tool);
  button.setAttribute("aria-keyshortcuts", entry.shortcut);
  button.tabIndex = index === 0 ? 0 : -1;
  toolbar.appendChild(button);
}

// The toolbar is one Tab stop; arrow keys move between tools.
const toolButtons = [...toolbar.querySelectorAll<HTMLButtonElement>(".tool-btn")];
for (const button of toolButtons) {
  button.addEventListener("focus", () => {
    for (const other of toolButtons) other.tabIndex = other === button ? 0 : -1;
  });
}
toolbar.addEventListener("keydown", (event) => {
  const index = toolButtons.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  const last = toolButtons.length - 1;
  let next: number | null = null;
  if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = index === 0 ? last : index - 1;
  else if (event.key === "ArrowRight" || event.key === "ArrowDown") next = index === last ? 0 : index + 1;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = last;
  if (next === null) return;
  event.preventDefault();
  toolButtons[next].focus();
});

// ------------------------------------------------------------ top bar

undoButton.title = `Undo (${keys("Z")})`;
redoButton.title = `Redo (${keys("Z", true)})`;
undoButton.addEventListener("click", () => editor.undo());
redoButton.addEventListener("click", () => editor.redo());
$<HTMLButtonElement>("#zoom-in").addEventListener("click", () => zoomAt(editor, 1.25, viewport.clientWidth / 2, viewport.clientHeight / 2));
$<HTMLButtonElement>("#zoom-out").addEventListener("click", () => zoomAt(editor, 0.8, viewport.clientWidth / 2, viewport.clientHeight / 2));
zoomLabel.addEventListener("click", () => {
  editor.view.zoom = 1;
  editor.emit();
});
fileNameInput.addEventListener("change", () => {
  editor.update((doc) => {
    doc.name = fileNameInput.value.trim().replace(/\.slate$/i, "") || "untitled";
  });
});
if (reviewMode) {
  fileNameInput.readOnly = true;
  fileNameInput.tabIndex = -1;
  reviewCommentsButton.addEventListener("click", () => setCommentsOpen(commentsPanel.classList.contains("hidden")));
  reviewEditButton.addEventListener("click", () => {
    const url = new URL(location.href);
    url.searchParams.delete("view");
    location.href = url.href;
  });
}

// ------------------------------------------------------------ preview

/** Opens the preview at the selected layer's screen, or where it was last. */
function openPreview(): void {
  const [selected] = editor.selectedIds();
  preview.open(selected ? rootFrameOf(editor.doc, selected)?.id : undefined);
}

function onPreviewToggled(open: boolean): void {
  // The settings panel stays usable beside the preview; the editor behind it does not.
  for (const child of previewRoot.parentElement!.children) {
    if (child !== previewRoot && child !== themePanel && child !== toastEl) (child as HTMLElement).inert = open;
  }
  if (!open) {
    previewButton.focus();
    return;
  }
  if (matchMedia("(max-width: 720px)").matches) closeThemePanel();
  if (!containsFocus(themePanel)) $<HTMLButtonElement>("#preview-close").focus();
}

previewButton.addEventListener("click", openPreview);

// ------------------------------------------------------------ canvas settings

const LOOK_KEY = "slate.look";
const lookSelects = [$<HTMLSelectElement>("#look-select"), $<HTMLSelectElement>("#preview-look")];
const projectFrameworks = new Map<string, Framework>();
let knownProjects: ProjectInfo[] = [];
let currentLook: Look = "design";
let shownFramework: Framework = "mui";

/** Shows components as a UI library draws them; the document stays as designed. */
function setLook(look: Look): void {
  currentLook = look;
  if (look === "design") delete stage.dataset.look;
  else stage.dataset.look = look;
  for (const select of lookSelects) select.value = look;
  writeLocal(LOOK_KEY, look);
}

/** The framework of the open project, or the last chosen look for other designs. */
function activeFramework(): Framework {
  const project = editor.file?.project;
  if (project) return projectFrameworks.get(project) ?? "mui";
  return isFramework(currentLook) ? currentLook : "mui";
}

function syncFrameworkLook(force = false): void {
  const framework = activeFramework();
  if (!force && framework === shownFramework) return;
  shownFramework = framework;
  setLook(framework);
}

/** Changes the framework of the open project, warning about components it lacks. */
async function chooseLook(look: Look): Promise<void> {
  const project = editor.file?.project;
  if (!project || !isFramework(look)) {
    setLook(look);
    return;
  }
  const info: ProjectInfo = knownProjects.find((entry) => entry.name === project) ?? {
    name: project,
    path: "",
    files: [],
    codebase: null,
    framework: projectFrameworks.get(project) ?? null,
  };
  const confirmed = await confirmFrameworkChange(info, look);
  if (!confirmed) {
    for (const select of lookSelects) select.value = currentLook;
    return;
  }
  try {
    await setProjectFramework(project, look);
    projectFrameworks.set(project, look);
    const known = knownProjects.find((entry) => entry.name === project);
    if (known) known.framework = look;
    shownFramework = look;
    setLook(look);
    toast(`Framework of ${project} set to ${frameworkLabel(look)}`);
    if (!projectsPanel.classList.contains("hidden")) void projectsView.reload();
  } catch (cause) {
    for (const select of lookSelects) select.value = currentLook;
    toast(`Could not change the framework: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
}

/** Warns when a framework lacks components the project's designs use. */
async function confirmFrameworkChange(project: ProjectInfo, framework: Framework): Promise<boolean> {
  const docs: DesignDoc[] = [];
  const seen = new Set<string>();
  for (const file of project.files) {
    seen.add(file.path);
    try {
      if (editor.file?.project === project.name && editor.file.path === file.path) {
        docs.push(editor.doc);
        continue;
      }
      docs.push(parseDesign((await readProjectFile(project.name, file.path)).text));
    } catch {
      // A file that cannot be read does not block the switch.
    }
  }
  if (editor.file?.project === project.name && !seen.has(editor.file.path)) docs.push(editor.doc);
  const combined = new Map<ComponentId, string[]>();
  for (const doc of docs) {
    for (const missing of missingComponents(doc, framework)) {
      combined.set(missing.component, [...(combined.get(missing.component) ?? []), ...missing.layers]);
    }
  }
  const missing = [...combined].map(([component, layers]) => ({ component, layers }));
  if (missing.length === 0) return true;
  const count = missing.reduce((total, entry) => total + entry.layers.length, 0);
  const answer = await ask(
    `Switch to ${frameworkLabel(framework)}?`,
    `${count} ${count === 1 ? "layer uses a component" : "layers use components"} that ${frameworkLabel(framework)} does not have: ${missingSummary(missing)}. They stay on the canvas, but ${frameworkLabel(framework)} has no look for them.`,
    [{ id: "switch", label: `Switch to ${frameworkLabel(framework)}`, kind: "primary" }],
  );
  return answer === "switch";
}

for (const select of lookSelects) {
  select.append(...LOOKS.map((look) => new Option(look.label, look.id)));
  select.addEventListener("change", () => void chooseLook(select.value as Look));
}
const savedLook = LOOKS.find((look) => look.id === readLocal(LOOK_KEY))?.id ?? "design";
setLook(savedLook);
shownFramework = isFramework(savedLook) ? savedLook : "mui";

let settings = loadSettings(browserLocal);

function applySettings(next: Settings): void {
  settings = next;
  Object.assign(editor.snap, { centers: next.snapCenters, edges: next.snapEdges });
  editor.snapDistance = next.snapDistance;
  editor.nudge = { small: next.nudge, big: next.bigNudge };
  stage.classList.toggle("no-grid", !next.showGrid);
  stage.classList.toggle("no-links", !next.showLinks);
}

function changeSettings(next: Settings): void {
  applySettings(next);
  saveSettings(browserLocal, next);
}
applySettings(settings);
function openDocs(slug?: string): void {
  setTab("docs");
  docsView.show(slug);
}

const settingsView = createSettingsView($<HTMLElement>("#settings-body"), () => settings, changeSettings, {
  docs: () => openDocs(),
  changelog: () => openDocs("changelog"),
  shortcuts: () => showShortcuts(),
  tour: () => showTour({ storage: browserLocal }),
  theme: () => {
    setTab("canvas");
    if (themePanel.classList.contains("hidden")) themeToggle.click();
  },
});
settingsOpenButton.addEventListener("click", () => setTab(stage.dataset.view === "settings" ? "canvas" : "settings"));
$<HTMLButtonElement>("#settings-close").addEventListener("click", () => setTab("canvas"));
$<HTMLButtonElement>("#docs-back").addEventListener("click", () => setTab("settings"));
settingsPanel.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setTab("canvas");
});

const PANELS_KEY = "slate.panels";
function setPanelsShown(shown: boolean): void {
  if (shown) delete stage.dataset.panels;
  else stage.dataset.panels = "off";
  writeLocal(PANELS_KEY, shown ? "on" : "off");
}
const togglePanels = (): void => setPanelsShown(stage.dataset.panels === "off");
setPanelsShown(readLocal(PANELS_KEY) !== "off");

const layersFilter = $<HTMLInputElement>("#layers-filter");
layersFilter.addEventListener("input", () => setLayerFilter(editor, layersList, layersFilter.value));
attachLayerDrag(editor, layersList, { rows: () => listedLayers(editor, layersList), expand: (id) => expandLayer(editor, id), toast });

editor.onRestored = (copies) =>
  toast(`${copies === 1 ? "A copy keeps" : `${copies} copies keep`} the layout of the main version - detach the copy to change it`);

// ------------------------------------------------------------ components

function showComponents(): void {
  renderComponents(editor, componentsBody, componentsSummary, {
    jump: jumpToNode,
    insert: (name) => {
      setTab("canvas");
      insertAtCenter(name);
    },
    add: insertComponent,
    framework: activeFramework,
  });
}

/** The middle of the selected frame, else the middle of the free canvas area. */
function insertionPoint(): { x: number; y: number } {
  const ids = editor.selectedIds();
  if (ids.length === 1) {
    const entry = editor.layout().get(ids[0]);
    if (entry?.node.type === "frame") return { x: entry.x + entry.w / 2, y: entry.y + entry.h / 2 };
  }
  const area = freeArea();
  return screenToWorld(editor.view, area.x + area.w / 2, area.y + area.h / 2);
}

function insertAtCenter(name: string): void {
  const at = insertionPoint();
  if (insertCopy(editor, name, at) === null) toast(`There is no component ${name}`);
}

function insertComponent(component: ComponentId): void {
  const at = insertionPoint();
  setTab("canvas");
  insertKitComponent(editor, component, at);
  toast(`${componentLabel(component)} added to the canvas`);
}

function makeComponent(): void {
  const obstacle = createComponent(editor);
  toast(obstacle ?? "Component created - insert copies from its menu or the Library");
}

window.addEventListener("editor:jump", (event) => jumpToNode((event as CustomEvent<{ id: string }>).detail.id));

// ------------------------------------------------------------ find and compare

const findView = createFindView($<HTMLElement>("#find-panel"), editor, { toast, jump: (id) => jumpToNode(id) });
const compareView = createCompareView();

interface Version {
  label: string;
  doc: DesignDoc;
}

/** Compares another version with the open design, from which single screens can be taken over. */
function compareWithOpen(title: string, other: Version, isOtherNewer: boolean): void {
  const mine: Version = { label: "Open design", doc: editor.doc };
  const [before, after] = isOtherNewer ? [mine, other] : [other, mine];
  const wantedSide = isOtherNewer ? "after" : "before";
  const currentSide = isOtherNewer ? "before" : "after";
  compareView.open({
    title,
    before,
    after,
    take: {
      label: isOtherNewer ? "Take this screen over" : "Restore this screen",
      run: (change) => {
        const [current, wanted] = isOtherNewer ? [change.before, change.after] : [change.after, change.before];
        editor.update((doc) => {
          if (wanted) {
            const added = takeScreen(doc, current, other.doc, wanted);
            if (!current && !isOtherNewer) return;
            if (!current) placeBeside(doc, [added]);
          } else if (current) doc.root = doc.root.filter((node) => node.id !== current.id);
        });
        mine.doc = editor.doc;
        toast(wanted ? `Took over ${change.name}` : `Removed ${change.name}`);
      },
    },
    takeLayer: {
      label: isOtherNewer ? "Take this layer" : "Restore this layer",
      run: (screen, change) => {
        let applied = false;
        editor.update((doc) => {
          const currentScreen = screen[currentSide] ? (findNode(doc.root, screen[currentSide]!.id) ?? null) : null;
          applied = applyLayerChange(doc, currentScreen, change, other.doc, wantedSide);
        });
        mine.doc = editor.doc;
        const name = change.path.split(" / ").pop() ?? change.path;
        toast(applied ? `${isOtherNewer ? "Took over" : "Restored"} ${name}` : `Could not apply ${name}`);
      },
    },
  });
}

async function compareWithSaved(): Promise<void> {
  const { file } = editor;
  if (!file) {
    toast("This design is not part of a project yet");
    return;
  }
  try {
    const { text } = await readProjectFile(file.project, file.path);
    compareWithOpen("Changes since the last save", { label: "Saved", doc: await parseInProject(file.project, file.path, text) }, false);
  } catch (error) {
    toast(`Could not read the saved design: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// ------------------------------------------------------------ screens from code

const codeOptions = (): { lang: string; width: number; height: number } => ({ lang: settings.codeLanguage, ...parseScreen(settings.codeScreen) });

const reportFailed = ({ failed }: CodeDesign): string =>
  failed.length === 0
    ? ""
    : `, ${failed.length} could not be drawn: ${failed
        .slice(0, 3)
        .map((entry) => entry.name)
        .join(", ")}${failed.length > 3 ? "…" : ""}`;

function openCodeDesign(project: string, path: string, result: CodeDesign, mode: "open" | "add"): void {
  const drawn = parseDesign(result.design);
  const count = drawn.root.length;
  if (count === 0) {
    toast(`Nothing was drawn${reportFailed(result)}`);
    return;
  }
  if (mode === "open") {
    editor.replaceDoc(drawn, { file: { project, path, version: null, saved: null } });
    syncFrameworkLook(true);
    session.check();
  } else {
    const added: DesignNode[] = [];
    editor.update((doc) => {
      for (const screen of drawn.root) added.push(takeScreen(doc, null, drawn, screen));
      placeBeside(doc, added);
    });
    editor.select(added.map((node) => node.id));
  }
  setTab("canvas");
  if (mode === "open") fitDesign();
  else fitSelection();
  toast(`${count === 1 ? "1 screen" : `${count} screens`} from code${reportFailed(result)}`);
}

/** Draws the screens of the design again from the code as it is now, and shows what differs. */
async function compareWithCode(): Promise<void> {
  const ids = [...new Set(editor.doc.root.flatMap((node) => node.source ?? []))];
  const project = editor.file?.project;
  if (ids.length === 0 || !project) {
    toast(ids.length === 0 ? "No screen of this design came from code" : "Save the design to a project with connected code first");
    return;
  }
  toast(`Drawing ${ids.length === 1 ? "1 screen" : `${ids.length} screens`} from code…`);
  try {
    const result = await drawCodeScreens(project, ids, { ...codeOptions(), ...sizeOfPages() }, editor.doc.name);
    const code = parseDesign(result.design);
    // Screens that never came from code are no difference.
    const mine = { ...editor.doc, root: editor.doc.root.filter((node) => node.source) };
    if (compareDesigns(mine, code).screens.every((screen) => screen.kind === "same")) toast("The design matches the code");
    else
      compareWithOpen(
        `Changes in the code${reportFailed(result)}`,
        {
          label: "Code now",
          doc: { ...code, tokens: { ...editor.doc.tokens, ...code.tokens }, root: [...code.root, ...editor.doc.root.filter((node) => !node.source)] },
        },
        true,
      );
  } catch (error) {
    toast(`Could not draw the screens: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The screen size most pages of the design were drawn for, so only real changes show up. */
function sizeOfPages(): { width: number; height: number } | null {
  const sizes = new Map<string, number>();
  for (const node of editor.doc.root) if (node.source) sizes.set(`${node.w}x${node.h}`, (sizes.get(`${node.w}x${node.h}`) ?? 0) + 1);
  const known = CODE_SCREENS.map((screen) => screen.id).filter((id) => sizes.has(id));
  const [best] = known.sort((a, b) => sizes.get(b)! - sizes.get(a)!);
  return best ? parseScreen(best) : null;
}

/** Adds the page of the Live tab to the design, or updates its earlier captured screen. */
function addCapturedScreen(page: unknown): void {
  const state: { result: ReturnType<typeof captureIntoDesign> } = { result: null };
  editor.update((doc) => {
    state.result = captureIntoDesign(doc, page);
  });
  const result = state.result;
  if (!result) {
    toast("There was nothing on the page to capture");
    return;
  }
  const { screen, updated } = result;
  jumpToNode(screen.id);
  fitSelection();
  if (updated) toast("Updated the captured screen from the live page");
  else toast((page as { isCut?: unknown }).isCut === true ? "Captured the page, without its last layers - it has too many" : "Captured the page as a screen");
}

// ------------------------------------------------------------ project files

const session = createFileSession(editor, {
  toast,
  changed: showFile,
  compare: (title, before, after) => {
    if (after.doc === editor.doc) compareWithOpen(title, before, true);
    else compareView.open({ title, before, after });
  },
});

let shownVersion = editor.file?.version;
function showFile(): void {
  const { file } = editor;
  if (file?.version !== shownVersion) {
    shownVersion = file?.version;
    if (!projectsPanel.classList.contains("hidden")) void projectsView.reload();
  }
  projectBadge.classList.toggle("hidden", !file);
  projectBadge.classList.toggle("unsaved", session.isDirty());
  projectBadge.textContent = file ? `${file.project} / ${file.path}` : "";
  projectBadge.title = !file
    ? ""
    : session.isDirty()
      ? `Unsaved changes in ${file.path}. Click to compare with the saved version.`
      : `${file.path} is saved. Click for its project.`;
  document.title = `${session.isDirty() ? "• " : ""}${editor.doc.name || "Untitled"} · Slate`;
}
session.check();
projectBadge.addEventListener("click", () => (session.isDirty() && editor.file?.version ? void compareWithSaved() : setProjectsOpen(true)));

window.addEventListener("focus", () => {
  if (settings.checkFile) void session.refresh();
});
window.setInterval(() => {
  if (settings.checkFile && document.visibilityState !== "hidden" && editor.file && !session.isDirty()) void session.refresh();
}, 2500);
window.addEventListener("beforeunload", (event) => {
  // The browser keeps the design; only one it could not hold would be lost.
  if (storageWarned && session.isDirty()) event.preventDefault();
});

/** Replaces the design by one of a project, after asking about unsaved changes. */
async function mayLeaveDesign(): Promise<boolean> {
  if (!session.isDirty()) return true;
  const answer = await ask("Save your changes first?", `${editor.file!.path} has unsaved changes.`, [
    { id: "discard", label: "Do not save", kind: "danger" },
    { id: "save", label: "Save", kind: "primary" },
  ]);
  return answer === "discard" || (answer === "save" && (await session.save()));
}

const projectsView = createProjectsView(projectsBody, {
  openFile: async (project, path, text, version) => {
    if (!(await mayLeaveDesign())) return;
    try {
      await session.opened(project, path, text, version);
      syncFrameworkLook(true);
      setTab("canvas");
      fitDesign();
      const warning = editor.doc.library?.errors?.[0];
      toast(warning ? `Opened ${project}/${path} - ${warning}` : `Opened ${project}/${path}`);
    } catch (error) {
      toast(`Could not open ${project}/${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  },
  active: () => editor.file,
  toast,
  openCode: async (project, path, result, mode) => {
    if (mode === "open" && !(await mayLeaveDesign())) return;
    openCodeDesign(project, path, result, mode);
  },
  code: {
    options: codeOptions,
    screens: CODE_SCREENS,
    change: ({ lang, screen }) => changeSettings({ ...settings, ...(lang ? { codeLanguage: lang } : {}), ...(screen ? { codeScreen: screen } : {}) }),
  },
  openLive: (url) => {
    setTab("live");
    liveView.open(url);
  },
  compareVersion: (project, path, entry, text) => {
    void parseInProject(project, path, text).then(
      (doc) => compareWithOpen(`${entry.subject} · ${new Date(entry.date).toLocaleString()}`, { label: `Version ${entry.short}`, doc }, false),
      (error) => toast(`Could not read that version: ${error instanceof Error ? error.message : String(error)}`),
    );
  },
  confirmFrameworkChange,
  onProjects: (projects) => {
    knownProjects = projects;
    projectFrameworks.clear();
    for (const project of projects) if (project.framework) projectFrameworks.set(project.name, project.framework);
    syncFrameworkLook();
  },
});

/** Shows or hides the projects beside the canvas, in place of the layers. */
function setProjectsOpen(isOpen: boolean): void {
  projectsPanel.classList.toggle("hidden", !isOpen);
  stage.classList.toggle("projects-open", isOpen);
  projectsToggle.setAttribute("aria-expanded", String(isOpen));
  projectsToggle.classList.toggle("active", isOpen);
  if (!isOpen) return;
  closeDrawers();
  projectsView.show();
}
projectsToggle.addEventListener("click", () => setProjectsOpen(projectsPanel.classList.contains("hidden")));
$<HTMLButtonElement>("#projects-close").addEventListener("click", () => {
  setProjectsOpen(false);
  projectsToggle.focus();
});
projectsPanel.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  setProjectsOpen(false);
  projectsToggle.focus();
});

type Tab = "canvas" | "code" | "tokens" | "overview" | "checks" | "screens" | "live" | "jsonforms" | "rust" | "icons" | "components" | "settings" | "docs";

const mainTabs = [...document.querySelectorAll<HTMLButtonElement>("#tabs .tab")];
const subtabs = $<HTMLElement>("#subtabs");
const groupedTabs = [...subtabs.querySelectorAll<HTMLButtonElement>(".tab")];
/** The view each group was last left at. */
const lastInGroup = new Map<string, Tab>();

const setTab = (tab: Tab): void => {
  // The drawers belong to the canvas; another view puts them away.
  if (tab !== "canvas") closeDrawers();
  stage.dataset.view = tab;
  const group =
    groupedTabs.find((button) => button.dataset.tab === tab)?.dataset.group ?? (tab === "code" || tab === "jsonforms" || tab === "rust" ? "source" : undefined);
  codeOpenButton.classList.toggle("active", group === "source");
  codeOpenButton.setAttribute("aria-pressed", String(group === "source"));
  checksOpenButton.classList.toggle("active", tab === "checks");
  checksOpenButton.setAttribute("aria-pressed", String(tab === "checks"));
  settingsOpenButton.setAttribute("aria-expanded", String(tab === "settings"));
  if (group) {
    lastInGroup.set(group, tab);
    stage.dataset.group = group;
  } else {
    delete stage.dataset.group;
  }
  subtabs.classList.toggle("hidden", !group);
  for (const button of [...mainTabs, ...groupedTabs]) {
    const grouped = groupedTabs.includes(button);
    button.classList.toggle("hidden", grouped && button.dataset.group !== group);
    const active = button.dataset.tab === tab || (!grouped && group !== undefined && button.dataset.group === group);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    // Keyboard navigation can reach a tab the strip scrolled out of view.
    if (active) button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  codePanel.classList.toggle("hidden", tab !== "code");
  tokensPanel.classList.toggle("hidden", tab !== "tokens");
  overviewPanel.classList.toggle("hidden", tab !== "overview");
  checksPanel.classList.toggle("hidden", tab !== "checks");
  screensPanel.classList.toggle("hidden", tab !== "screens");
  livePanel.classList.toggle("hidden", tab !== "live");
  jsonformsPanel.classList.toggle("hidden", tab !== "jsonforms");
  rustPanel.classList.toggle("hidden", tab !== "rust");
  iconsPanel.classList.toggle("hidden", tab !== "icons");
  componentsPanel.classList.toggle("hidden", tab !== "components");
  settingsPanel.classList.toggle("hidden", tab !== "settings");
  docsPanel.classList.toggle("hidden", tab !== "docs");
  if (tab === "code") {
    codeInput.value = serializeDesign(editor.doc);
    codeError.textContent = "";
  }
  if (tab === "overview") renderOverview(editor, overviewBody, overviewSummary, jumpToNode);
  if (tab === "tokens" && !containsFocus(tokensList)) renderTokens(editor, tokensList);
  if (tab === "checks") showChecks();
  if (tab === "screens") renderScreens(editor, screensBody, screensSummary, jumpToNode, copyText, exportScreenImage);
  if (tab === "live") liveView.show();
  if (tab === "icons") renderIconBrowser(editor, iconsBody, iconsSummary, { onPick: pickIcon });
  if (tab === "jsonforms") showJsonForms();
  if (tab === "rust") generateEgui();
  if (tab === "components") showComponents();
  if (tab === "settings") {
    settingsView.render();
    // No tab leads here, so the strip stays reachable through its first one.
    mainTabs[0].tabIndex = 0;
    $<HTMLButtonElement>("#settings-close").focus();
  }
  if (tab === "docs") docsView.show();
};

const FIT_MARGIN = 28;

/** The part of the canvas no panel covers. */
function freeArea(): Bounds {
  const stageBox = viewport.getBoundingClientRect();
  const isDrawer = matchMedia("(max-width: 1180px)").matches;
  const left = (projectsPanel.classList.contains("hidden") ? leftPanel : projectsPanel).getBoundingClientRect();
  const right = inspector.getBoundingClientRect();
  const x = !isDrawer && left.width > 0 ? left.right - stageBox.left : 0;
  const end = !matchMedia("(max-width: 900px)").matches && right.width > 0 ? right.left - stageBox.left : stageBox.width;
  const y = $("#topbar").getBoundingClientRect().bottom - stageBox.top;
  return { x, y, w: Math.max(80, end - x), h: Math.max(80, stageBox.height - y - 60) };
}

function zoomTo(bounds: Bounds | null, maxZoom: number): void {
  if (!bounds) return;
  const area = freeArea();
  const view = fitBounds(bounds, area.w, area.h, FIT_MARGIN, maxZoom);
  Object.assign(editor.view, { zoom: view.zoom, panX: view.panX + area.x, panY: view.panY + area.y });
  editor.emit();
}

const fitDesign = (): void => zoomTo(boxOf(editor.layout(), [...editor.layout().keys()]), 1.5);
const fitSelection = (): void => zoomTo(boxOf(editor.layout(), editor.selectedIds()), 2);

/** Selects a layer and centers it on the canvas - used by the Overview paths. */
const jumpToNode = (id: string): void => {
  const entry = editor.layout().get(id);
  setTab("canvas");
  editor.select([id]);
  if (entry) {
    const area = freeArea();
    editor.view.panX = area.x + area.w / 2 - (entry.x + entry.w / 2) * editor.view.zoom;
    editor.view.panY = area.y + area.h / 2 - (entry.y + entry.h / 2) * editor.view.zoom;
  }
  editor.emit();
};

/** Shows a screen (and state) on the canvas - used by links and the Screens panel. */
const navigateToScreen = (screen: string, state?: string): void => {
  const frame = findScreenFrame(editor.doc, screen, state);
  if (frame) jumpToNode(frame.id);
  else toast(`No frame for screen ${screen}${state ? ` · ${state}` : ""}`);
};

/** Draws screen frames as one image and downloads it - the Screens panel's export. */
const exportScreenImage = (frames: Array<{ frameId: string; title?: string }>, name: string): void => {
  const image = renderMockImage(editor.doc, frames);
  if (image.frameCount === 0) {
    toast("Nothing to export");
    return;
  }
  const file = `${editor.doc.name || "mock"} ${name}`;
  void downloadMockPng(image, file).then(
    () => toast(`Exported ${file}.png`),
    (error) => toast(`Could not export: ${error instanceof Error ? error.message : String(error)}`),
  );
};

window.addEventListener("editor:navigate", (event) => {
  const detail = (event as CustomEvent<{ screen: string; state?: string }>).detail;
  navigateToScreen(detail.screen, detail.state);
});

/** Retargets the selected icon layer, or adds the icon at the viewport center. */
const pickIcon = (ref: IconRef): void => {
  icons.rememberIcon(ref);
  const ids = editor.selectedIds();
  if (ids.length === 1) {
    const node = findNode(editor.doc.root, ids[0]);
    if (node?.type === "icon") {
      editor.update((doc) => {
        const target = findNode(doc.root, ids[0]);
        if (!target) return;
        target.icon = ref;
        target.name = ref.library === "mui" ? ref.name : `${ref.set}:${ref.name}`;
      });
      return;
    }
  }
  const center = screenToWorld(editor.view, viewport.clientWidth / 2, viewport.clientHeight / 2);
  let id = "";
  editor.update((doc) => {
    const node = createNode("icon", {
      x: Math.round(center.x - 12),
      y: Math.round(center.y - 12),
      icon: ref,
      name: ref.library === "mui" ? ref.name : `${ref.set}:${ref.name}`,
    });
    doc.root.push(node);
    moveInto(doc, [node.id], dropPlace(doc, editor.layout(), [node.id], center.x, center.y));
    id = node.id;
  });
  editor.select([id]);
};

window.addEventListener("editor:open-icons", (event) => {
  const ref = (event as CustomEvent<{ ref?: IconRef }>).detail?.ref;
  if (ref) showIconInBrowser(ref);
  setTab("icons");
});

codeOpenButton.addEventListener("click", () => {
  if (stage.dataset.group === "source") setTab("canvas");
  else setTab(lastInGroup.get("source") ?? "code");
});

checksOpenButton.addEventListener("click", () => setTab(stage.dataset.view === "checks" ? "canvas" : "checks"));

const activateTab = (button: HTMLButtonElement): void => {
  const { tab, group } = button.dataset;
  setTab((tab ?? lastInGroup.get(group!) ?? groupedTabs.find((entry) => entry.dataset.group === group)!.dataset.tab) as Tab);
};

for (const strip of [mainTabs, groupedTabs]) {
  for (const button of strip) {
    button.addEventListener("click", () => activateTab(button));
    // Selection follows focus: arrows move between tabs, Home/End jump to the edges.
    button.addEventListener("keydown", (event) => {
      const shown = strip.filter((entry) => !entry.classList.contains("hidden"));
      const index = shown.indexOf(button);
      let next: number | null = null;
      if (event.key === "ArrowRight") next = (index + 1) % shown.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + shown.length) % shown.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = shown.length - 1;
      if (next === null) return;
      event.preventDefault();
      activateTab(shown[next]);
      shown[next].focus();
    });
  }
}

$<HTMLButtonElement>("#code-apply").addEventListener("click", async () => {
  try {
    const file = editor.file;
    const doc = file ? await parseInProject(file.project, file.path, codeInput.value) : await parseWithLibraries(codeInput.value, null, async () => null);
    editor.replaceDoc(doc, { label: "Applied code" });
    codeError.textContent = "";
    setTab("code");
    toast("Design updated from code");
  } catch (error) {
    codeError.textContent = error instanceof Error ? error.message : String(error);
  }
});
$<HTMLButtonElement>("#code-revert").addEventListener("click", () => setTab("code"));

// ------------------------------------------------------------ jsonforms

function showIssues(issues: ReturnType<typeof jsonformsIssues>): void {
  jfIssues.replaceChildren();
  if (issues.length === 0) {
    const ok = document.createElement("div");
    ok.className = "jf-ok";
    ok.textContent = "No issues - this form is ready for JSONForms.";
    jfIssues.appendChild(ok);
    return;
  }
  for (const issue of issues) {
    const row = document.createElement("div");
    row.className = `jf-issue ${issue.severity}`;
    const badge = document.createElement("span");
    badge.className = "jf-severity";
    badge.textContent = issue.severity;
    const message = document.createElement("span");
    message.textContent = issue.message;
    row.append(badge, message);
    if (issue.path) {
      const path = document.createElement("span");
      path.className = "jf-path";
      path.textContent = issue.path;
      row.appendChild(path);
    }
    jfIssues.appendChild(row);
  }
}

function readSchemas(): { ui: JsonFormsElement | null; data: unknown; messages: Record<string, string> } {
  let data: unknown;
  try {
    data = parseDataSchema(jfDataInput.value);
  } catch (error) {
    throw new Error(`Data schema: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  let ui: JsonFormsElement | null = null;
  if (jfUiInput.value.trim()) {
    try {
      ui = parseUiSchema(jfUiInput.value);
    } catch (error) {
      throw new Error(`UI schema: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  }
  let messages: Record<string, string> = {};
  if (jfMessagesInput.value.trim()) {
    try {
      messages = parseMessagesJson(jfMessagesInput.value);
    } catch (error) {
      throw new Error(`Messages: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  }
  return { ui, data, messages };
}

function updateJsonFormsStatus(): void {
  jfError.textContent = "";
  try {
    const { ui, data } = readSchemas();
    const issues = jsonformsIssues(ui, data);
    showIssues(issues);
    const errors = issues.filter((issue) => issue.severity === "error").length;
    const warnings = issues.length - errors;
    jfStatus.textContent = `${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}`;
  } catch (error) {
    jfError.textContent = error instanceof Error ? error.message : String(error);
    jfIssues.replaceChildren();
    jfStatus.textContent = "";
  }
}

/** Fills the panel from the canvas: its data schema and the exported ui schema. */
function showJsonForms(): void {
  const data = editor.doc.jsonforms?.dataSchema;
  jfDataInput.value = data === undefined ? "" : JSON.stringify(data, null, 2);
  const ui = exportJsonForms(editor.doc);
  jfUiInput.value = ui ? JSON.stringify(ui, null, 2) : "";
  const messages = editor.doc.jsonforms?.messages;
  jfMessagesInput.value = messages && Object.keys(messages).length > 0 ? JSON.stringify(messages, null, 2) : "";
  updateJsonFormsStatus();
}

jfDataInput.addEventListener("input", updateJsonFormsStatus);
jfUiInput.addEventListener("input", updateJsonFormsStatus);
jfMessagesInput.addEventListener("input", updateJsonFormsStatus);

$<HTMLButtonElement>("#jf-import").addEventListener("click", () => {
  try {
    const { ui, data, messages } = readSchemas();
    if (!ui) throw new Error("Paste a UI schema first");
    editor.replaceDoc(importJsonForms(ui, data, editor.doc.name || "JSONForms", messages), { label: "Imported form" });
    setTab("canvas");
    toast("Imported the JSONForms layout");
  } catch (error) {
    jfError.textContent = error instanceof Error ? error.message : String(error);
  }
});

$<HTMLButtonElement>("#jf-export").addEventListener("click", () => {
  const ui = exportJsonForms(editor.doc);
  if (!ui) {
    jfError.textContent = "Nothing is bound to JSONForms on the canvas yet";
    return;
  }
  jfUiInput.value = JSON.stringify(ui, null, 2);
  const data = editor.doc.jsonforms?.dataSchema;
  jfDataInput.value = data === undefined ? "" : JSON.stringify(data, null, 2);
  const messages = editor.doc.jsonforms?.messages;
  jfMessagesInput.value = messages && Object.keys(messages).length > 0 ? JSON.stringify(messages, null, 2) : "";
  updateJsonFormsStatus();
  toast("Exported the canvas to the UI schema");
});

$<HTMLButtonElement>("#jf-download").addEventListener("click", () => {
  const ui = exportJsonForms(editor.doc);
  if (!ui) {
    jfError.textContent = "Nothing is bound to JSONForms on the canvas yet";
    return;
  }
  downloadText(`${(editor.doc.name || "form").replace(/[^\w.-]+/g, "-")}.ui.json`, `${JSON.stringify(ui, null, 2)}\n`);
});

$<HTMLButtonElement>("#jf-download-bundle").addEventListener("click", () => {
  const bundle = exportJsonFormsBundle(editor.doc);
  if (!bundle) {
    jfError.textContent = "Nothing is bound to JSONForms on the canvas yet";
    return;
  }
  downloadText(`${(editor.doc.name || "form").replace(/[^\w.-]+/g, "-")}.jsonforms.json`, `${JSON.stringify(bundle, null, 2)}\n`);
});

for (const format of ["json", "properties"] as const) {
  $(format === "json" ? "#jf-download-messages-json" : "#jf-download-messages-properties").addEventListener("click", () => {
    const messages = editor.doc.jsonforms?.messages;
    if (!messages || Object.keys(messages).length === 0) {
      jfError.textContent = "There are no messages on this form yet";
      return;
    }
    const slug = (editor.doc.name || "form").replace(/[^\w.-]+/g, "-");
    if (format === "json") downloadText(`${slug}.messages.json`, messagesToJson(messages), "application/json");
    else downloadText(`${slug}.messages.properties`, messagesToProperties(messages), "text/plain");
    jfError.textContent = "";
  });
}

// ------------------------------------------------------------ rust · egui

function generateEgui(): void {
  rustCode.value = exportEgui(editor.doc);
  rustError.textContent = "";
  const lines = rustCode.value.split("\n").length;
  rustStatus.textContent = `${lines} lines · egui target`;
}

$<HTMLButtonElement>("#rust-export").addEventListener("click", generateEgui);
$<HTMLButtonElement>("#rust-import").addEventListener("click", () => {
  try {
    editor.replaceDoc(importEgui(rustCode.value, editor.doc.name || "egui"), { label: "Imported egui" });
    rustError.textContent = "";
    setTab("canvas");
    toast("Imported the egui layout");
  } catch (error) {
    rustError.textContent = error instanceof Error ? error.message : String(error);
  }
});
$<HTMLButtonElement>("#rust-copy").addEventListener("click", () => copyText(rustCode.value, "egui code"));
$<HTMLButtonElement>("#rust-download").addEventListener("click", () => {
  downloadText(`${(editor.doc.name || "design").replace(/[^\w.-]+/g, "_")}_ui.rs`, rustCode.value, "text/rust");
});

// ------------------------------------------------------------ theme

const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const savedTheme = loadTheme(browserLocal);
let themeState: ThemeState = savedTheme ?? defaultTheme(prefersDark.matches);
/** True while nothing explicit has been chosen, so the system can still flip it. */
let followsSystem = !savedTheme;

// A company default ships as company-theme.json next to index.html; a user's
// own choice always wins over it. Local files cannot fetch a sibling file.
if (!savedTheme && location.protocol !== "file:") {
  try {
    const response = await fetch("./company-theme.json");
    if (response.ok) {
      const company = parseThemeJson(await response.text());
      if (company) {
        themeState = { ...company, mode: "custom" };
        followsSystem = false;
      }
    }
  } catch {
    // no company default - keep the light/dark default
  }
}

prefersDark.addEventListener("change", (event) => {
  if (!followsSystem) return;
  themeState = defaultTheme(event.matches);
  applyTheme(document.documentElement, themeState);
  syncThemePanel();
});

const themeColorInputs = new Map<string, HTMLInputElement>();
for (const spec of THEME_COLORS) {
  const label = document.createElement("label");
  label.className = "theme-color";
  const name = document.createElement("span");
  name.textContent = spec.label;
  const input = document.createElement("input");
  input.type = "color";
  input.dataset.key = spec.key;
  input.setAttribute("aria-label", spec.label);
  input.addEventListener("input", () => {
    themeState = { ...themeState, mode: "custom", colors: { ...themeState.colors, [spec.key]: input.value } };
    if (spec.key === "bg") themeState.base = isDark(input.value) ? "dark" : "light";
    commitTheme();
  });
  label.append(name, input);
  themeColors.appendChild(label);
  themeColorInputs.set(spec.key, input);
}

function syncThemePanel(): void {
  themeColors.classList.toggle("hidden", themeState.mode !== "custom");
  for (const button of themeModes.querySelectorAll<HTMLButtonElement>("button")) {
    const active = button.dataset.mode === themeState.mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  const computed = getComputedStyle(document.documentElement);
  for (const [key, input] of themeColorInputs) {
    const value = themeState.colors[key] ?? computed.getPropertyValue(`--${key}`).trim();
    if (/^#[0-9a-f]{6}$/i.test(value) && document.activeElement !== input) input.value = value;
  }
  if (document.activeElement !== themeJsonInput) themeJsonInput.value = themeJson(themeState);
}

function commitTheme(): void {
  followsSystem = false;
  applyTheme(document.documentElement, themeState);
  saveTheme(browserLocal, themeState);
  syncThemePanel();
}

for (const button of themeModes.querySelectorAll<HTMLButtonElement>("button")) {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode as ThemeMode;
    themeState = { ...themeState, mode };
    if (mode === "custom" && Object.keys(themeState.colors).length === 0) {
      // Start the custom theme from whatever is on screen right now.
      const computed = getComputedStyle(document.documentElement);
      const colors: Record<string, string> = {};
      for (const spec of THEME_COLORS) {
        const value = computed.getPropertyValue(`--${spec.key}`).trim();
        if (/^#[0-9a-f]{6}$/i.test(value)) colors[spec.key] = value;
      }
      themeState = { ...themeState, colors };
    }
    commitTheme();
  });
}

themeToggle.addEventListener("click", () => {
  const hidden = themePanel.classList.toggle("hidden");
  themeToggle.setAttribute("aria-expanded", String(!hidden));
  if (hidden) return;
  syncThemePanel();
  preview.render();
});

function closeThemePanel(): void {
  themePanel.classList.add("hidden");
  themeToggle.setAttribute("aria-expanded", "false");
}

$<HTMLButtonElement>("#theme-close").addEventListener("click", closeThemePanel);

themePanel.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  // One Escape closes one thing: the preview behind the panel stays open.
  event.stopPropagation();
  closeThemePanel();
  if (preview.isOpen()) $<HTMLButtonElement>("#preview-close").focus();
  else themeToggle.focus();
});

$<HTMLButtonElement>("#theme-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(themeJson(themeState));
    toast("Theme JSON copied");
  } catch {
    toast("Could not copy the theme");
  }
});

$<HTMLButtonElement>("#theme-reset").addEventListener("click", () => {
  themeState = defaultTheme(false);
  commitTheme();
});

themeJsonInput.addEventListener("input", () => {
  themeStatus.textContent = "";
});

$<HTMLButtonElement>("#theme-apply").addEventListener("click", () => {
  const parsed = parseThemeJson(themeJsonInput.value);
  if (!parsed) {
    themeStatus.textContent = 'Not a theme - expected {"colors":{"bg":"#…"}}';
    return;
  }
  themeStatus.textContent = "";
  themeState = parsed;
  commitTheme();
  toast("Theme applied");
});

applyTheme(document.documentElement, themeState);
syncThemePanel();

let toastTimer = 0;
function toast(message: string): void {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add("hidden"), 2400);
}

function copyText(text: string, label: string): void {
  navigator.clipboard.writeText(text).then(
    () => toast(`${label} copied`),
    () => toast("Could not copy to the clipboard"),
  );
}

/** Saves text to a file through a temporary object URL. */
function downloadText(name: string, text: string, type = "application/json"): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Rasterizes an exported mock SVG and downloads it as a PNG. */
async function downloadMockPng(image: MockImage, name: string, scale = 2): Promise<void> {
  const blob = new Blob([image.svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("the exported SVG could not be rendered"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2D canvas context");
    context.scale(scale, scale);
    context.drawImage(img, 0, 0, image.width, image.height);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("the PNG could not be encoded");
    const pngUrl = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = `${name.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "mock"}.png`;
    link.click();
    URL.revokeObjectURL(pngUrl);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ------------------------------------------------------------ file actions

function saveFile(): void {
  // A document opened from a project saves back to its file; anything else
  // downloads as a .slate file.
  if (editor.file) {
    void session.save();
    return;
  }
  const name = (fileNameInput.value.trim() || "design").replace(/\.slate$/i, "");
  const blob = new Blob([serializeDesign(editor.doc)], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.slate`;
  link.click();
  URL.revokeObjectURL(url);
}

fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (/\.json$/i.test(file.name)) {
      const bundle = readJsonFormsBundle(JSON.parse(text) as unknown);
      if (!bundle) throw new Error("no ui schema in that JSON - expected one, or a { uiSchema, dataSchema } bundle");
      editor.replaceDoc(importJsonForms(bundle.uiSchema, bundle.dataSchema, editor.doc.name || "JSONForms", bundle.messages), {
        file: null,
        label: "Opened form",
      });
    } else {
      editor.replaceDoc(await parseWithLibraries(text, null, async () => null), { file: null, label: "Opened file" });
    }
    toast(`Opened ${file.name}`);
  } catch (error) {
    toast(`Could not open: ${error instanceof Error ? error.message : String(error)}`);
  }
  fileInput.value = "";
});
let networkInfoRequest: Promise<ServerNetworkInfo | null> | null = null;

/** The local server's LAN addresses, when the page itself is opened on localhost. */
function loadNetworkInfo(): Promise<ServerNetworkInfo | null> {
  if (!isLoopbackHostname(location.hostname)) return Promise.resolve(null);
  networkInfoRequest ??= fetch("api/network", { headers: { accept: "application/json" } })
    .then(async (response) => (response.ok ? ((await response.json()) as ServerNetworkInfo) : null))
    .catch(() => null);
  return networkInfoRequest;
}

async function shareLink(review = false): Promise<void> {
  const encoded = base64UrlEncode(await gzip(serializeDesign(editor.doc)));
  const info = await loadNetworkInfo();
  const share = new URL(preferredShareUrl(location.href, info));
  if (review) share.searchParams.set("view", "review");
  else share.searchParams.delete("view");
  share.hash = `design=${encoded}`;
  // Keep the address bar on the address this tab was opened from.
  const current = new URL(location.href);
  if (review) current.searchParams.set("view", "review");
  else current.searchParams.delete("view");
  current.hash = `design=${encoded}`;
  history.replaceState(null, "", `${current.pathname}${current.search}${current.hash}`);
  try {
    await navigator.clipboard.writeText(share.href);
    if (share.host !== location.host) toast(`${review ? "Review link" : "Link"} copied for your local network`);
    else toast(review ? "Review link copied" : "Link copied");
  } catch {
    toast("Link is in the address bar");
  }
}

async function shareOnLocalNetwork(): Promise<void> {
  const encoded = base64UrlEncode(await gzip(serializeDesign(editor.doc)));
  const info = await loadNetworkInfo();
  if (isLoopbackHostname(location.hostname) && (!info || info.networkUrls.length === 0)) {
    toast("Network sharing is off - start Slate with --host (or HOST=0.0.0.0)");
    return;
  }
  const url = new URL(preferredShareUrl(location.href, info));
  url.searchParams.set("view", "review");
  url.hash = `design=${encoded}`;
  try {
    await navigator.clipboard.writeText(url.href);
    toast(`Network review link copied (${url.host})`);
  } catch {
    toast("Could not copy the network link");
  }
}

function newDesign(): void {
  const doc = createDoc("Untitled");
  addScreen(doc, "Home");
  editor.replaceDoc(doc, { file: null, label: "New design" });
  setTab("canvas");
  fitDesign();
  toast(`New design - ${keys("Z")} brings the last one back`);
}

// ------------------------------------------------------------ left panel extras

$<HTMLButtonElement>("#add-frame").addEventListener("click", () => {
  const center = screenToWorld(editor.view, viewport.clientWidth / 2, viewport.clientHeight / 2);
  let id = "";
  editor.update((doc) => {
    const frame = createNode("frame", { name: "Frame", x: Math.round(center.x - 240), y: Math.round(center.y - 160), w: 480, h: 320 });
    doc.root.push(frame);
    id = frame.id;
  });
  editor.select([id]);
});

$<HTMLButtonElement>("#add-token").addEventListener("click", () => {
  const palette = ["#4f6bf0", "#f2b84b", "#4caf7d", "#d96c4f", "#8b5cf6", "#1b1b1a"];
  const count = Object.keys(editor.doc.tokens).length;
  let name = `color-${count + 1}`;
  while (editor.doc.tokens[name] !== undefined) name = `${name}-x`;
  editor.update((doc) => {
    doc.tokens[name] = palette[count % palette.length];
  });
  setTab("tokens");
});

// ------------------------------------------------------------ agent

interface AgentPreview {
  changes: AgentChange[];
  selected: Set<string>;
  after: DesignDoc;
  changedIds: string[];
  base: string;
  applied: boolean;
  discarded: boolean;
}

interface ChatMessage {
  id: number;
  role: "user" | "agent";
  text: string;
  status?: "review" | "resolved";
  preview?: AgentPreview;
}

const messages: ChatMessage[] = [];
let messageId = 0;

function applyPreview(message: ChatMessage): void {
  const preview = message.preview;
  if (!preview || preview.applied || preview.discarded) return;
  if (preview.selected.size === 0) {
    toast("Choose at least one change to apply");
    return;
  }
  const base = JSON.parse(preview.base) as DesignDoc;
  const result = applyAgentChanges(base, preview.after, preview.selected, editor.doc);
  if (result.applied === 0) {
    toast(result.skipped.length > 0 ? "Those changes no longer fit the design" : "Nothing to apply");
    return;
  }
  editor.replaceDoc(result.doc, { label: result.applied === 1 ? "Applied agent change" : `Applied ${result.applied} agent changes` });
  const survivors = preview.changedIds.filter((id) => findNode(editor.doc.root, id));
  if (survivors.length > 0) editor.select(survivors);
  preview.applied = true;
  message.status = "review";
  renderMessages();
  toast(
    result.skipped.length > 0
      ? `Applied ${result.applied} change${result.applied === 1 ? "" : "s"}, skipped ${result.skipped.length}`
      : `Applied ${result.applied} change${result.applied === 1 ? "" : "s"} - Undo reverts it`,
  );
}

function renderPreview(bubble: HTMLElement, message: ChatMessage): void {
  const preview = message.preview;
  if (!preview || preview.discarded) return;
  bubble.classList.add("has-diff");
  const diff = document.createElement("div");
  diff.className = `msg-diff${preview.applied ? " applied" : ""}`;
  for (const change of preview.changes) {
    const row = document.createElement("label");
    row.className = `diff-row ${change.kind}`;
    row.title = change.path;
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = preview.selected.has(change.id);
    box.disabled = preview.applied;
    box.setAttribute("aria-label", `${change.kind} ${change.name}`);
    box.addEventListener("change", () => {
      if (box.checked) preview.selected.add(change.id);
      else preview.selected.delete(change.id);
      renderMessages();
    });
    const main = document.createElement("span");
    main.className = "diff-main";
    const head = document.createElement("span");
    head.className = "diff-head";
    const kind = document.createElement("span");
    kind.className = `diff-kind ${change.kind}`;
    kind.textContent = change.kind;
    const name = document.createElement("strong");
    name.textContent = change.name;
    head.append(kind, name);
    if (change.path && change.path !== change.name)
      head.append(Object.assign(document.createElement("span"), { className: "diff-path", textContent: change.path }));
    const details = document.createElement("span");
    details.className = "diff-details";
    details.textContent = change.details.join(" · ");
    main.append(head, details);
    row.append(box, main);
    diff.appendChild(row);
  }
  bubble.appendChild(diff);
  if (!preview.applied) {
    const actions = document.createElement("div");
    actions.className = "diff-actions";
    const count = preview.selected.size;
    const apply = document.createElement("button");
    apply.type = "button";
    apply.className = "primary-btn small";
    apply.textContent = count === preview.changes.length ? `Apply ${count}` : `Apply ${count} of ${preview.changes.length}`;
    apply.disabled = count === 0;
    apply.title = "Applies the chosen changes as one undoable step";
    apply.addEventListener("click", (event) => {
      event.preventDefault();
      applyPreview(message);
    });
    const discard = document.createElement("button");
    discard.type = "button";
    discard.className = "ghost-btn small";
    discard.textContent = "Discard";
    discard.addEventListener("click", (event) => {
      event.preventDefault();
      preview.discarded = true;
      renderMessages();
    });
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = preview.applied ? "" : "Preview before applying";
    actions.append(apply, discard, hint);
    bubble.appendChild(actions);
  }
}

function renderMessages(): void {
  agentMessages.replaceChildren();
  for (const message of messages) {
    const bubble = document.createElement("div");
    bubble.className = `msg ${message.role}`;
    bubble.textContent = message.text;
    if (message.role === "agent") {
      renderPreview(bubble, message);
      if (message.preview?.discarded) {
        const meta = document.createElement("div");
        meta.className = "msg-meta";
        meta.append(Object.assign(document.createElement("span"), { textContent: "Discarded" }));
        bubble.appendChild(meta);
      } else if (message.status) {
        const meta = document.createElement("div");
        meta.className = "msg-meta";
        const label = document.createElement("span");
        label.textContent = message.status === "review" ? "To Review" : "Resolved";
        const resolve = document.createElement("button");
        resolve.className = `review-btn${message.status === "resolved" ? " done" : ""}`;
        resolve.textContent = message.status === "review" ? "Resolve" : "Done";
        resolve.addEventListener("click", () => {
          message.status = message.status === "review" ? "resolved" : "review";
          renderMessages();
        });
        meta.append(label, resolve);
        bubble.appendChild(meta);
      }
    }
    agentMessages.appendChild(bubble);
  }
  agentMessages.scrollTop = agentMessages.scrollHeight;
}

agentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const prompt = agentInput.value.trim();
  if (!prompt) return;
  agentInput.value = "";
  messages.push({ id: ++messageId, role: "user", text: prompt });
  const beforeDoc = editor.doc;
  const before = JSON.stringify(beforeDoc);
  const result = runAgent(prompt, beforeDoc, editor.selectedIds());
  const changed = JSON.stringify(result.doc) !== before;
  if (changed) {
    const changes = diffDocuments(beforeDoc, result.doc);
    if (changes.length > 0) {
      messages.push({
        id: ++messageId,
        role: "agent",
        text: result.reply,
        preview: {
          changes,
          selected: new Set(changes.map((change) => change.id)),
          after: result.doc,
          changedIds: result.changedIds,
          base: before,
          applied: false,
          discarded: false,
        },
      });
    } else {
      editor.update((doc) => Object.assign(doc, result.doc));
      const survivors = result.changedIds.filter((id) => findNode(editor.doc.root, id));
      if (survivors.length > 0) editor.select(survivors);
      messages.push({ id: ++messageId, role: "agent", text: result.reply, status: "review" });
    }
  } else {
    messages.push({ id: ++messageId, role: "agent", text: result.reply });
  }
  renderMessages();
});

$<HTMLButtonElement>("#agent-toggle").addEventListener("click", () => {
  agentPanel.classList.toggle("hidden");
  $<HTMLButtonElement>("#agent-toggle").classList.toggle("active", !agentPanel.classList.contains("hidden"));
  if (!agentPanel.classList.contains("hidden")) agentInput.focus();
});
$<HTMLButtonElement>("#agent-close").addEventListener("click", () => {
  agentPanel.classList.add("hidden");
  $<HTMLButtonElement>("#agent-toggle").classList.remove("active");
});

// ------------------------------------------------------------ history

function formatSnapshotTime(time: number): string {
  const date = new Date(time);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function renderHistoryList(): void {
  const items = editor.history();
  const currentIndex = editor.historyIndex();
  const key = currentIndex + "|" + items.map((item) => `${item.index}:${item.label}:${item.current ? 1 : 0}`).join("|");
  if (historyList.dataset.key === key) return;
  historyList.dataset.key = key;
  historyList.replaceChildren();
  for (const item of items) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = `history-row${item.current ? " current" : ""}${item.index > currentIndex ? " future" : ""}`;
    row.title = item.index === 0 ? "Jump to the start" : `Jump to after "${item.label}"`;
    const label = document.createElement("span");
    label.className = "history-label";
    label.textContent = item.label;
    const time = document.createElement("span");
    time.className = "history-time";
    time.textContent = item.time === null ? "" : formatSnapshotTime(item.time);
    row.append(label, time);
    row.addEventListener("click", () => {
      editor.jumpToHistory(item.index);
    });
    historyList.appendChild(row);
  }
}

let recoverySnapshots: RecoverySnapshot[] = [];

function renderRecoveryList(): void {
  recoveryList.replaceChildren();
  if (recoverySnapshots.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-note";
    empty.textContent = "Snapshots appear while you edit.";
    recoveryList.appendChild(empty);
    return;
  }
  for (const snapshot of recoverySnapshots) {
    const row = document.createElement("div");
    row.className = "history-row recovery-row";
    const info = document.createElement("span");
    info.className = "history-recovery-info";
    const label = document.createElement("span");
    label.className = "history-label";
    label.textContent = snapshot.label;
    const meta = document.createElement("span");
    meta.className = "history-time";
    meta.textContent = `${snapshot.name} · ${formatSnapshotTime(snapshot.time)}`;
    info.append(label, meta);
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "ghost-btn small";
    restore.textContent = "Restore";
    restore.addEventListener("click", () => void restoreRecovery(snapshot));
    row.append(info, restore);
    recoveryList.appendChild(row);
  }
}

async function loadRecoveryList(): Promise<void> {
  recoverySnapshots = await recoveryStore.list();
  renderRecoveryList();
}

async function restoreRecovery(snapshot: RecoverySnapshot): Promise<void> {
  try {
    const doc = await parseWithLibraries(snapshot.text, null, async () => null);
    editor.replaceDoc(doc, { label: `Restored · ${snapshot.label}` });
    toast(`Restored snapshot from ${formatSnapshotTime(snapshot.time)}`);
  } catch {
    toast("That recovery snapshot could not be opened");
  }
}

function setHistoryOpen(open: boolean): void {
  historyPanel.classList.toggle("hidden", !open);
  historyButton.classList.toggle("active", open);
  historyButton.setAttribute("aria-expanded", String(open));
  if (open) {
    historyList.dataset.key = "";
    renderHistoryList();
    void loadRecoveryList();
  }
}

historyButton.addEventListener("click", () => setHistoryOpen(historyPanel.classList.contains("hidden")));
$<HTMLButtonElement>("#history-close").addEventListener("click", () => setHistoryOpen(false));

// ------------------------------------------------------------ comments

let pendingComment: { x: number; y: number } | null = null;

/** Opens or closes the comments panel; pins follow it. */
function setCommentsOpen(open: boolean): void {
  commentsPanel.classList.toggle("hidden", !open);
  commentsToggle.classList.toggle("active", open);
  commentsToggle.setAttribute("aria-expanded", String(open));
  reviewCommentsButton.classList.toggle("active", open);
  reviewCommentsButton.setAttribute("aria-pressed", String(open));
  if (open) editor.showComments = true;
  editor.emit();
}

/** Live Markdown + mermaid preview under the composer. */
function updateCommentPreview(): void {
  const text = commentText.value;
  if (text.trim() === "") {
    commentPreview.replaceChildren();
    commentPreview.classList.add("hidden");
    return;
  }
  commentPreview.innerHTML = renderMarkdown(text, { mermaid: renderMermaid });
  commentPreview.classList.remove("hidden");
}

window.addEventListener("editor:comment-request", (event) => {
  const detail = (event as CustomEvent<{ worldX: number; worldY: number; screenX: number; screenY: number }>).detail;
  pendingComment = { x: detail.worldX, y: detail.worldY };
  commentComposer.classList.remove("hidden");
  commentComposer.style.left = `${Math.min(Math.max(12, detail.screenX + 14), viewport.clientWidth - 320)}px`;
  commentComposer.style.top = `${Math.min(Math.max(12, detail.screenY + 14), viewport.clientHeight - 170)}px`;
  // Focus after the click finishes, or the canvas steals it back.
  window.setTimeout(() => commentText.focus(), 0);
});

commentText.addEventListener("input", updateCommentPreview);

commentComposer.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = commentText.value.trim();
  if (!text || !pendingComment) return;
  const pin = { id: newCommentId(), x: pendingComment.x, y: pendingComment.y, text, resolved: false, author: "You" };
  editor.update((doc) => {
    (doc.comments ??= []).push(pin);
  });
  commentText.value = "";
  updateCommentPreview();
  pendingComment = null;
  commentComposer.classList.add("hidden");
  editor.tool = "select";
  setCommentsOpen(true);
});
$<HTMLButtonElement>("#comment-cancel").addEventListener("click", () => {
  pendingComment = null;
  commentComposer.classList.add("hidden");
});
commentsToggle.addEventListener("click", () => setCommentsOpen(commentsPanel.classList.contains("hidden")));
commentsToggle.setAttribute("aria-expanded", "false");

// A pin jumps to its comment in the panel.
refs.overlay.addEventListener("click", (event) => {
  const pin = (event.target as HTMLElement).closest<HTMLElement>(".comment-pin");
  if (!pin) return;
  if (commentsPanel.classList.contains("hidden")) setCommentsOpen(true);
  const item = pin.dataset.commentId ? commentsPanel.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(pin.dataset.commentId)}"]`) : null;
  if (!item) return;
  item.scrollIntoView({ block: "nearest" });
  item.classList.add("flash");
  window.setTimeout(() => item.classList.remove("flash"), 1200);
});

// ------------------------------------------------------------ dock extras

/** Drawers only exist on narrow screens (CSS); the class is harmless on desktop. */
function toggleDrawer(panel: HTMLElement, other: HTMLElement, button: HTMLButtonElement): void {
  const open = !panel.classList.contains("drawer-open");
  panel.classList.toggle("drawer-open", open);
  other.classList.remove("drawer-open");
  button.classList.toggle("active", open);
  for (const id of ["#layers-toggle", "#inspector-toggle"]) {
    const toggle = $(id) as HTMLButtonElement;
    toggle.classList.toggle("active", (id === "#layers-toggle" ? leftPanel : inspector).classList.contains("drawer-open"));
  }
}

function closeDrawers(): void {
  leftPanel.classList.remove("drawer-open");
  inspector.classList.remove("drawer-open");
  $<HTMLButtonElement>("#layers-toggle").classList.remove("active");
  $<HTMLButtonElement>("#inspector-toggle").classList.remove("active");
}

$<HTMLButtonElement>("#layers-toggle").addEventListener("click", (event) => toggleDrawer(leftPanel, inspector, event.currentTarget as HTMLButtonElement));
$<HTMLButtonElement>("#inspector-toggle").addEventListener("click", (event) => toggleDrawer(inspector, leftPanel, event.currentTarget as HTMLButtonElement));
// A tap on the canvas puts the drawers away, like a real modal would.
viewport.addEventListener("pointerdown", closeDrawers);
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeDrawers();
  if (!themePanel.classList.contains("hidden")) closeThemePanel();
  else preview.close();
});

// ------------------------------------------------------------ interactions

const showShortcuts = (): void => {
  setTab("docs");
  docsView.show("shortcuts");
};

/** The clipboard API needs permission; where it is refused, copies still work inside the editor. */
let ownClipboard = "";
const copySelection = (): void => {
  ownClipboard = copyLayers(editor.doc, editor.selectedIds());
  navigator.clipboard?.writeText(ownClipboard).catch(() => {});
};
const pasteSelection = async (): Promise<void> => {
  try {
    const clipboard = navigator.clipboard as unknown as { read?: () => Promise<Array<{ types: string[]; getType: (type: string) => Promise<Blob> }>> };
    if (clipboard?.read) {
      for (const entry of await clipboard.read()) {
        const type = entry.types.find((candidate) => candidate.startsWith("image/"));
        if (!type) continue;
        const blob = await entry.getType(type);
        const file = new File([blob], type === "image/svg+xml" ? "pasted.svg" : "pasted-image.png", { type });
        const result = await importImageFile(editor, viewport, file);
        if (result.ok) {
          if (result.message) toast(result.message);
          return;
        }
      }
    }
  } catch {
    // Image clipboard access may be refused; fall back to text.
  }
  const text = await (navigator.clipboard?.readText() ?? Promise.reject()).catch(() => ownClipboard);
  if (!pasteIntoEditor(editor, viewport, text)) toast("Nothing to paste");
};

const menu = createMenu($<HTMLElement>("#menu"));
const fileMenu = $<HTMLButtonElement>("#file-menu");
fileMenu.addEventListener("click", () => {
  const box = fileMenu.getBoundingClientRect();
  menu.open(
    [
      { label: "New design", run: newDesign },
      { label: "Open file…", shortcut: keys("O"), run: () => fileInput.click() },
      { label: "Projects…", run: () => setProjectsOpen(true) },
      "separator",
      { label: editor.file ? "Save to project" : "Save as .slate file", shortcut: keys("S"), run: saveFile },
      { label: "Copy share link", run: () => void shareLink() },
      { label: "Copy review link", run: () => void shareLink(true) },
      { label: "Share on local network", run: () => void shareOnLocalNetwork() },
      "separator",
      { label: "Find and replace…", shortcut: keys("F"), run: () => findView.open() },
      { label: "Compare with the saved version", disabled: !editor.file?.version, run: () => void compareWithSaved() },
      { label: "Compare with the code", disabled: !editor.doc.root.some((node) => node.source), run: () => void compareWithCode() },
      "separator",
      { label: stage.dataset.panels === "off" ? "Show panels" : "Hide panels", shortcut: "\\", run: togglePanels },
      { label: "Search everything", shortcut: keys("K"), run: () => openPalette() },
      { label: "Settings", run: () => setTab("settings") },
      { label: "Welcome tour", run: () => showTour({ storage: browserLocal }) },
      { label: "Keyboard shortcuts", shortcut: "?", run: showShortcuts },
    ],
    box.left,
    box.bottom + 8,
  );
});

function openContextMenu(x: number, y: number): void {
  const count = editor.selection.size;
  const none = count === 0;
  const single = count === 1 ? findNode(editor.doc.root, editor.selectedIds()[0]) : null;
  const items: MenuItem[] = [
    { label: "Copy", shortcut: keys("C"), disabled: none, run: copySelection },
    { label: "Paste", shortcut: keys("V"), run: () => void pasteSelection() },
    { label: "Duplicate", shortcut: keys("D"), disabled: none, run: () => duplicateSelection(editor) },
    "separator",
    {
      label: "Group",
      shortcut: keys("G"),
      disabled: none,
      run: () => {
        if (!groupSelection(editor)) toast("Only layers of the same frame can be grouped, screens cannot");
      },
    },
    { label: "Ungroup", shortcut: keys("G", true), disabled: !single || single.children.length === 0, run: () => ungroupSelection(editor) },
    { label: "Bring forward", shortcut: keys("]"), disabled: !single, run: () => reorder(editor, 1) },
    { label: "Send backward", shortcut: keys("["), disabled: !single, run: () => reorder(editor, -1) },
    "separator",
    ...componentItems(),
    "separator",
    { label: "Zoom to selection", shortcut: "2", disabled: none, run: fitSelection },
    { label: "Preview", shortcut: "P", run: openPreview },
    "separator",
    { label: "Delete", shortcut: "Del", disabled: none, run: () => deleteSelection(editor) },
  ];
  menu.open(items, x, y);
}

/** What the selection can do as, or with, a reusable component. */
function componentItems(): MenuItem[] {
  const ids = editor.selectedIds();
  const node = ids.length === 1 ? findNode(editor.doc.root, ids[0]) : null;
  const copy = selectedCopy(editor);
  if (copy) {
    const master = mastersOf(editor.doc).get(copy.instance!);
    return [
      { label: `Go to component ${copy.instance}`, disabled: !master, run: () => jumpToNode(master!.id) },
      { label: "Reset changes of this copy", disabled: countOverrides(editor, copy) === 0, run: () => resetCopy(editor, copy.id) },
      { label: "Detach copy", run: () => detachCopy(editor, copy.id) },
    ];
  }
  if (node?.master) {
    const name = node.master;
    return [
      { label: `Insert copy of ${name}`, run: () => insertAtCenter(name) },
      { label: "Dissolve component", run: () => dissolveComponent(editor, name) },
    ];
  }
  return [{ label: "Create component", shortcut: keys("K", true), disabled: !node || componentObstacle(editor.doc, node.id) !== null, run: makeComponent }];
}

/** Everything the palette can run, reach or find. */
function collectCommands(): Command[] {
  const commands: Command[] = [];
  const add = (detail: string, title: string, run: () => void, shortcut?: string): void => {
    commands.push({ title, detail, run, shortcut });
  };
  for (const button of [...mainTabs, ...groupedTabs]) {
    if (button.dataset.tab) add("Go to", button.textContent ?? "", () => activateTab(button));
  }
  add("Action", "Preview the design", openPreview, "P");
  add("Action", "New screen", () => {
    let id = "";
    editor.update((doc) => {
      id = addScreen(doc)?.id ?? "";
    });
    jumpToNode(id);
  });
  add("Action", "New design", newDesign);
  add("Action", "Open file", () => fileInput.click(), keys("O"));
  add("Action", "Save", saveFile, keys("S"));
  add("Action", "Copy share link", () => void shareLink());
  add("Action", "Copy review link", () => void shareLink(true));
  add("Action", "Share on local network", () => void shareOnLocalNetwork());
  add("Action", "Fit the design", fitDesign, "0");
  add("Action", "Zoom to selection", fitSelection, "2");
  add("Action", "Show or hide panels", togglePanels, "\\");
  add("Action", "Projects", () => setProjectsOpen(true));
  add("Action", "Find and replace", () => findView.open(), keys("F"));
  add("Action", "Replace a color", () => findView.open("color"));
  add("Action", "Compare with the saved version", () => void compareWithSaved());
  add("Action", "Compare with the code", () => void compareWithCode());
  add("Action", "Create component", makeComponent, keys("K", true));
  add("Action", "Import SVG as layers", () => svgInput.click());
  add("Action", "Add vertical guide", () => addGuideAtCenter("x"));
  add("Action", "Add horizontal guide", () => addGuideAtCenter("y"));
  add("Action", "Clear guides", () =>
    editor.update((doc) => {
      delete doc.guides;
    }, "Clear guides"),
  );
  for (const name of mastersOf(editor.doc).keys()) add("Component", `Insert copy of ${name}`, () => insertAtCenter(name));
  for (const spec of componentsFor(activeFramework())) add("Component", `Add ${spec.label}`, () => insertComponent(spec.id));
  add("Action", "Open settings", () => setTab("settings"));
  add("Action", "Open checks", () => setTab("checks"));
  add("Action", "Documentation", () => openDocs());
  add("Action", "Changelog", () => openDocs("changelog"));
  add("Action", "Show welcome tour", () => showTour({ storage: browserLocal }));
  add("Action", "Theme and screen sizes", () => {
    if (themePanel.classList.contains("hidden")) themeToggle.click();
  });
  add("Action", "Keyboard shortcuts", showShortcuts, "?");
  for (const look of LOOKS) add("Component look", look.label, () => void chooseLook(look.id));
  for (const viewport of VIEWPORTS) add("Preview", `Preview on ${viewport.label.toLowerCase()}`, () => preview.pickViewport(viewport.id));
  add("Preview", "Compare all sizes", () => preview.pickViewport("all"));
  for (const frame of editor.doc.root) {
    if (frame.type !== "frame") continue;
    const state = screenStateOf(frame);
    add("Screen", state === "default" ? screenIdOf(frame) : `${screenIdOf(frame)} · ${state}`, () => jumpToNode(frame.id));
  }
  const paths = new Map<string, string>();
  walkNodes(editor.doc.root, (node, parent) => {
    const path = parent ? (paths.get(parent.id) ?? "") : "";
    paths.set(node.id, path ? `${path} / ${node.name}` : node.name);
    if (parent) add(path, node.name, () => jumpToNode(node.id));
  });
  return commands;
}

const openPalette = createPalette($<HTMLDialogElement>("#palette"), collectCommands);
const paletteButton = $<HTMLButtonElement>("#palette-open");
paletteButton.title = `Search commands and layers (${keys("K")})`;
paletteButton.addEventListener("click", openPalette);

window.addEventListener("editor:toast", (event) => {
  const message = (event as CustomEvent<{ message?: string }>).detail?.message;
  if (message) toast(message);
});

let lastGuideTap: { id: string; time: number; x: number; y: number } | null = null;
refs.overlay.addEventListener("pointerdown", (event) => {
  if (editor.readOnly || event.button !== 0) return;
  const guideEl = (event.target as HTMLElement).closest?.(".ruler-guide") as HTMLElement | null;
  const id = guideEl?.dataset.guideId;
  if (!id) return;
  const guide = editor.doc.guides?.find((entry) => entry.id === id);
  if (!guide) return;
  event.preventDefault();
  event.stopPropagation();
  const tap = viewportEventPoint(event);
  const now = performance.now();
  const isDouble =
    lastGuideTap !== null && lastGuideTap.id === id && now - lastGuideTap.time < 350 && Math.hypot(tap.x - lastGuideTap.x, tap.y - lastGuideTap.y) < 6;
  lastGuideTap = { id, time: now, x: tap.x, y: tap.y };
  if (isDouble) {
    lastGuideTap = null;
    editor.update((doc) => {
      removeRulerGuide(doc, id);
    }, "Remove guide");
    return;
  }
  const axis = guide.axis;
  const label = axis === "x" ? "Move vertical guide" : "Move horizontal guide";
  editor.beginHistory(label);
  const move = (moveEvent: PointerEvent): void => {
    const p = viewportEventPoint(moveEvent);
    const point = screenToWorld(editor.view, p.x, p.y);
    if (moveRulerGuide(editor.doc, id, axis === "x" ? point.x : point.y)) editor.touchDoc();
  };
  const up = (): void => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    editor.commitHistory(label);
    editor.touchDoc();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
});
refs.overlay.addEventListener("dblclick", (event) => {
  if (editor.readOnly) return;
  const guideEl = (event.target as HTMLElement).closest?.(".ruler-guide") as HTMLElement | null;
  const id = guideEl?.dataset.guideId;
  if (!id) return;
  event.preventDefault();
  editor.update((doc) => {
    removeRulerGuide(doc, id);
  }, "Remove guide");
});
bindRuler($<HTMLElement>("#ruler-top"), "y");
bindRuler($<HTMLElement>("#ruler-left"), "x");

attachInteractions(editor, viewport, {
  focusAgent: () => {
    agentPanel.classList.remove("hidden");
    $<HTMLButtonElement>("#agent-toggle").classList.add("active");
    agentInput.focus();
  },
  save: saveFile,
  open: () => fileInput.click(),
  shortcuts: showShortcuts,
  preview: openPreview,
  fit: fitDesign,
  fitSelection,
  palette: openPalette,
  find: () => findView.open(),
  component: makeComponent,
  togglePanels,
  contextMenu: openContextMenu,
  toast,
  zoomIn: () => zoomAt(editor, 1.25, viewport.clientWidth / 2, viewport.clientHeight / 2),
  zoomOut: () => zoomAt(editor, 0.8, viewport.clientWidth / 2, viewport.clientHeight / 2),
  navigate: navigateToScreen,
});

let hoverRaf = 0;
let hoverPoint: { x: number; y: number } | null = null;
viewport.addEventListener("pointermove", (event) => {
  if (event.buttons !== 0) return;
  const rect = viewport.getBoundingClientRect();
  hoverPoint = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  if (hoverRaf) return;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0;
    if (!hoverPoint) return;
    const world = screenToWorld(editor.view, hoverPoint.x, hoverPoint.y);
    const hit = pickLayer(editor, hitTest(editor.layout(), editor.doc, world.x, world.y));
    const found = hit?.node.id ?? null;
    if (found !== editor.hoverId) {
      editor.hoverId = found;
      scheduleRender();
    }
  });
});
viewport.addEventListener("pointerleave", () => {
  if (editor.hoverId !== null) {
    editor.hoverId = null;
    scheduleRender();
  }
});

// ------------------------------------------------------------ start

installTooltips(document, window);
renderMessages();
render();
fitDesign();
if (!reviewMode) maybeShowTour({ storage: browserLocal });
