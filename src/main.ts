// Boots the editor: builds the toolbar, wires panels, the agent chat, the
// code/tokens drawers and the render loop.

import type { DesignDoc, IconRef, JsonFormsElement } from "./model.ts";
import { createNode, findNode, newCommentId } from "./model.ts";
import { Editor, type Tool } from "./state.ts";
import { computeLayout, hitTest } from "./layout.ts";
import { fitView, renderCanvas, screenToWorld, type CanvasRefs } from "./canvas.ts";
import { attachInteractions, zoomAt } from "./interaction.ts";
import { parseDesign, serializeDesign } from "./format.ts";
import { runAgent } from "./agent.ts";
import { renderComments, renderInspector, renderLayers, renderOverview, renderScreens, renderTokens } from "./panels.ts";
import { exportJsonForms, exportJsonFormsBundle, importJsonForms, jsonformsIssues, parseDataSchema, parseUiSchema, readJsonFormsBundle } from "./jsonforms.ts";
import { findScreenFrame } from "./flow.ts";
import {
  applyTheme,
  defaultTheme,
  isDark,
  loadTheme,
  parseThemeJson,
  saveTheme,
  themeJson,
  THEME_COLORS,
  type ThemeMode,
  type ThemeState,
} from "./theme.ts";
import { createDocsView } from "./docs.ts";
import { createLiveView } from "./live.ts";
import { createProjectsView, saveProjectFile } from "./projects.ts";
import { exportEgui, importEgui } from "./egui.ts";
import { renderMarkdown } from "./markdown.ts";
import { renderMermaid } from "./mermaid.ts";
import { renderMockImage, type MockImage } from "./export-image.ts";
import { createShortcutsSheet } from "./shortcuts.ts";
import { welcomeDoc } from "./welcome.ts";
import { icons } from "./icons.ts";
import { loadIconBrowserState, renderIconBrowser, showIconInBrowser } from "./icon-browser.ts";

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

function base64UrlDecode(encoded: string): Uint8Array {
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

async function loadInitialDoc(): Promise<DesignDoc> {
  const hash = location.hash.slice(1);
  if (hash.startsWith("design=")) {
    try {
      return parseDesign(await gunzip(base64UrlDecode(hash.slice("design=".length))));
    } catch {
      // fall through to the saved design
    }
  }
  const saved = localStorage.getItem("slate.doc");
  if (saved) {
    try {
      return parseDesign(saved);
    } catch {
      // fall through to the welcome design
    }
  }
  return welcomeDoc();
}

const editor = new Editor(await loadInitialDoc());

// ------------------------------------------------------------ elements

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
  copy: copyText,
});
const jsonformsPanel = $<HTMLElement>("#jsonforms-panel");
const rustPanel = $<HTMLElement>("#rust-panel");
const rustCode = $<HTMLTextAreaElement>("#rust-code");
const rustError = $<HTMLElement>("#rust-error");
const rustStatus = $<HTMLElement>("#rust-status");
const projectsPanel = $<HTMLElement>("#projects-panel");
const projectsBody = $<HTMLElement>("#projects-body");
const projectBadge = $<HTMLButtonElement>("#project-badge");
const iconsPanel = $<HTMLElement>("#icons-panel");
const iconsBody = $<HTMLElement>("#icons-body");
const iconsSummary = $<HTMLElement>("#icons-summary");
const jfDataInput = $<HTMLTextAreaElement>("#jf-data-input");
const jfUiInput = $<HTMLTextAreaElement>("#jf-ui-input");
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
const toastEl = $<HTMLElement>("#toast");
const fileInput = $<HTMLInputElement>("#file-input");

const containsFocus = (element: HTMLElement): boolean => element.contains(document.activeElement);

// ------------------------------------------------------------ render loop

function scheduleRender(): void {
  // Synchronous on purpose: the document is small, and interactions (entering
  // text edit, focusing a fresh element) depend on the DOM being current.
  render();
}

function render(): void {
  const layout = computeLayout(editor.doc);
  renderCanvas(refs, editor.doc, layout, editor.view, {
    selection: editor.selectedIds(),
    hoverId: editor.hoverId,
    marquee: editor.marquee,
    editingId: editor.editingId,
    comments: editor.comments,
    showComments: editor.showComments,
  });

  for (const className of [...viewport.classList]) {
    if (className.startsWith("tool-")) viewport.classList.remove(className);
  }
  viewport.classList.add(`tool-${editor.tool}`);

  // While a drag is in progress only the canvas and the inspector follow it;
  // panels that rebuild the whole document wait for the release.
  if (!editor.isPending()) {
    if (!containsFocus(layersList)) renderLayers(editor, layersList);
    if (!containsFocus(tokensList)) renderTokens(editor, tokensList);
    renderComments(editor, commentsPanel);
    if (!overviewPanel.classList.contains("hidden")) renderOverview(editor, overviewBody, overviewSummary, jumpToNode);
    if (!screensPanel.classList.contains("hidden")) renderScreens(editor, screensBody, screensSummary, jumpToNode, copyText, exportScreenImage);
    if (!iconsPanel.classList.contains("hidden")) renderIconBrowser(editor, iconsBody, iconsSummary, { onPick: pickIcon });
  }
  if (!containsFocus(inspector)) renderInspector(editor, inspector);

  zoomLabel.textContent = `${Math.round(editor.view.zoom * 100)}%`;
  undoButton.disabled = !editor.canUndo();
  redoButton.disabled = !editor.canRedo();
  if (document.activeElement !== fileNameInput) fileNameInput.value = `${editor.doc.name || "untitled"}.slate`;
  for (const button of toolbar.querySelectorAll<HTMLElement>(".tool-btn")) {
    button.classList.toggle("active", button.dataset.tool === editor.tool);
  }
}

let saveTimer = 0;
editor.onChange(() => {
  scheduleRender();
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    localStorage.setItem("slate.doc", serializeDesign(editor.doc));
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

undoButton.addEventListener("click", () => editor.undo());
redoButton.addEventListener("click", () => editor.redo());
$<HTMLButtonElement>("#zoom-in").addEventListener("click", () => zoomAt(editor, 1.25, viewport.clientWidth / 2, viewport.clientHeight / 2));
$<HTMLButtonElement>("#zoom-out").addEventListener("click", () => zoomAt(editor, 0.8, viewport.clientWidth / 2, viewport.clientHeight / 2));
zoomLabel.addEventListener("click", () => {
  editor.view.zoom = 1;
  editor.emit();
});
fileNameInput.addEventListener("change", () => {
  editor.doc.name = fileNameInput.value.trim().replace(/\.slate$/i, "") || "untitled";
  editor.emit();
});

// ------------------------------------------------------------ project files

interface OpenProjectFile {
  project: string;
  path: string;
}

function readStoredProject(): OpenProjectFile | null {
  try {
    const raw = localStorage.getItem("slate.project");
    if (!raw) return null;
    const value = JSON.parse(raw) as { project?: unknown; path?: unknown };
    return typeof value.project === "string" && typeof value.path === "string" ? { project: value.project, path: value.path } : null;
  } catch {
    return null;
  }
}

let projectFile: OpenProjectFile | null = readStoredProject();

/** Remembers (or forgets) the project file the document belongs to. */
function setProjectFile(next: OpenProjectFile | null): void {
  projectFile = next;
  if (next) localStorage.setItem("slate.project", JSON.stringify(next));
  else localStorage.removeItem("slate.project");
  projectBadge.textContent = next ? `${next.project} / ${next.path}` : "";
  projectBadge.classList.toggle("hidden", !next);
}
setProjectFile(projectFile);
projectBadge.addEventListener("click", () => setTab("projects"));

const projectsView = createProjectsView(
  projectsBody,
  {
    openFile: (project, path, text) => {
      try {
        editor.replaceDoc(parseDesign(text));
        setProjectFile({ project, path });
        setTab("canvas");
        toast(`Opened ${project}/${path}`);
      } catch (error) {
        toast(`Could not open ${project}/${path}: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
    active: () => projectFile,
    toast,
  },
);

type Tab = "canvas" | "code" | "tokens" | "overview" | "screens" | "live" | "jsonforms" | "rust" | "icons" | "projects" | "docs";

const tabButtons = [...document.querySelectorAll<HTMLButtonElement>("#tabs .tab")];

const setTab = (tab: Tab): void => {
  // The drawers belong to the canvas; another view puts them away.
  if (tab !== "canvas") closeDrawers();
  for (const button of tabButtons) {
    const active = button.dataset.tab === tab;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    // Keyboard navigation can reach a tab the strip scrolled out of view.
    if (active) button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  codePanel.classList.toggle("hidden", tab !== "code");
  tokensPanel.classList.toggle("hidden", tab !== "tokens");
  overviewPanel.classList.toggle("hidden", tab !== "overview");
  screensPanel.classList.toggle("hidden", tab !== "screens");
  livePanel.classList.toggle("hidden", tab !== "live");
  jsonformsPanel.classList.toggle("hidden", tab !== "jsonforms");
  rustPanel.classList.toggle("hidden", tab !== "rust");
  iconsPanel.classList.toggle("hidden", tab !== "icons");
  projectsPanel.classList.toggle("hidden", tab !== "projects");
  docsPanel.classList.toggle("hidden", tab !== "docs");
  if (tab === "code") {
    codeInput.value = serializeDesign(editor.doc);
    codeError.textContent = "";
  }
  if (tab === "overview") renderOverview(editor, overviewBody, overviewSummary, jumpToNode);
  if (tab === "screens") renderScreens(editor, screensBody, screensSummary, jumpToNode, copyText, exportScreenImage);
  if (tab === "live") liveView.show();
  if (tab === "icons") renderIconBrowser(editor, iconsBody, iconsSummary, { onPick: pickIcon });
  if (tab === "jsonforms") showJsonForms();
  if (tab === "rust") generateEgui();
  if (tab === "projects") projectsView.show();
  if (tab === "docs") docsView.show();
};

/** Selects a layer and centers it on the canvas - used by the Overview paths. */
const jumpToNode = (id: string): void => {
  const entry = computeLayout(editor.doc).get(id);
  setTab("canvas");
  editor.select([id]);
  if (entry) {
    editor.view.panX = viewport.clientWidth / 2 - (entry.x + entry.w / 2) * editor.view.zoom;
    editor.view.panY = viewport.clientHeight / 2 - (entry.y + entry.h / 2) * editor.view.zoom;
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
    id = node.id;
  });
  editor.select([id]);
};

window.addEventListener("editor:open-icons", (event) => {
  const ref = (event as CustomEvent<{ ref?: IconRef }>).detail?.ref;
  if (ref) showIconInBrowser(ref);
  setTab("icons");
});

for (const button of tabButtons) {
  button.addEventListener("click", () => setTab(button.dataset.tab as Tab));
  // Selection follows focus: arrows move between tabs, Home/End jump to the edges.
  button.addEventListener("keydown", (event) => {
    const index = tabButtons.indexOf(button);
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabButtons.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabButtons.length) % tabButtons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabButtons.length - 1;
    if (next === null) return;
    event.preventDefault();
    const target = tabButtons[next];
    setTab(target.dataset.tab as Tab);
    target.focus();
  });
}

$<HTMLButtonElement>("#code-apply").addEventListener("click", () => {
  try {
    const doc = parseDesign(codeInput.value);
    editor.replaceDoc(doc);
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

function readSchemas(): { ui: JsonFormsElement | null; data: unknown } {
  let data: unknown;
  try {
    data = parseDataSchema(jfDataInput.value);
  } catch (error) {
    throw new Error(`Data schema: ${error instanceof Error ? error.message : String(error)}`);
  }
  let ui: JsonFormsElement | null = null;
  if (jfUiInput.value.trim()) {
    try {
      ui = parseUiSchema(jfUiInput.value);
    } catch (error) {
      throw new Error(`UI schema: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { ui, data };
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
  updateJsonFormsStatus();
}

jfDataInput.addEventListener("input", updateJsonFormsStatus);
jfUiInput.addEventListener("input", updateJsonFormsStatus);

$<HTMLButtonElement>("#jf-import").addEventListener("click", () => {
  try {
    const { ui, data } = readSchemas();
    if (!ui) throw new Error("Paste a UI schema first");
    editor.replaceDoc(importJsonForms(ui, data, editor.doc.name || "JSONForms"));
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
    editor.replaceDoc(importEgui(rustCode.value, editor.doc.name || "egui"));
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
const savedTheme = loadTheme(localStorage);
let themeState: ThemeState = savedTheme ?? defaultTheme(prefersDark.matches);
/** True while nothing explicit has been chosen, so the system can still flip it. */
let followsSystem = !savedTheme;

// A company default ships as company-theme.json next to index.html; a user's
// own choice always wins over it.
if (!savedTheme) {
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
  const names: Record<ThemeMode, string> = { light: "Light", dark: "Dark", custom: "Custom" };
  themeToggle.textContent = themeState.mode === "dark" ? "☀" : themeState.mode === "custom" ? "◑" : "☾";
  themeToggle.title = `Theme: ${names[themeState.mode]}`;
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
  saveTheme(localStorage, themeState);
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
  if (!hidden) syncThemePanel();
});

$<HTMLButtonElement>("#theme-close").addEventListener("click", () => {
  themePanel.classList.add("hidden");
  themeToggle.setAttribute("aria-expanded", "false");
});

themePanel.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  themePanel.classList.add("hidden");
  themeToggle.setAttribute("aria-expanded", "false");
  themeToggle.focus();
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

function toast(message: string): void {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  window.setTimeout(() => toastEl.classList.add("hidden"), 2200);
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
  if (projectFile) {
    const target = projectFile;
    void saveProjectFile(target.project, target.path, serializeDesign(editor.doc)).then(
      (result) => toast(`Saved ${target.project}/${target.path}${result.version ? ` · ${result.version.short}` : ""}`),
      (error) => toast(`Could not save: ${error instanceof Error ? error.message : String(error)}`),
    );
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

$<HTMLButtonElement>("#save").addEventListener("click", saveFile);
$<HTMLButtonElement>("#open").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (/\.json$/i.test(file.name)) {
      const bundle = readJsonFormsBundle(JSON.parse(text) as unknown);
      if (!bundle) throw new Error("no ui schema in that JSON - expected one, or a { uiSchema, dataSchema } bundle");
      editor.replaceDoc(importJsonForms(bundle.uiSchema, bundle.dataSchema, editor.doc.name || "JSONForms"));
    } else {
      editor.replaceDoc(parseDesign(text));
    }
    // A standalone file is no longer the project file that was open.
    setProjectFile(null);
    toast(`Opened ${file.name}`);
  } catch (error) {
    toast(`Could not open: ${error instanceof Error ? error.message : String(error)}`);
  }
  fileInput.value = "";
});
$<HTMLButtonElement>("#share").addEventListener("click", async () => {
  const encoded = base64UrlEncode(await gzip(serializeDesign(editor.doc)));
  history.replaceState(null, "", `#design=${encoded}`);
  try {
    await navigator.clipboard.writeText(location.href);
    toast("Link copied");
  } catch {
    toast("Link is in the address bar");
  }
});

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

interface ChatMessage {
  id: number;
  role: "user" | "agent";
  text: string;
  status?: "review" | "resolved";
}

const messages: ChatMessage[] = [];
let messageId = 0;

function renderMessages(): void {
  agentMessages.replaceChildren();
  for (const message of messages) {
    const bubble = document.createElement("div");
    bubble.className = `msg ${message.role}`;
    bubble.textContent = message.text;
    if (message.role === "agent" && message.status) {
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
  const before = JSON.stringify(editor.doc);
  const result = runAgent(prompt, editor.doc, editor.selectedIds());
  const changed = JSON.stringify(result.doc) !== before;
  if (changed) {
    editor.replaceDoc(result.doc);
    const survivors = result.changedIds.filter((id) => findNode(editor.doc.root, id));
    if (survivors.length > 0) editor.select(survivors);
  }
  messages.push({ id: ++messageId, role: "agent", text: result.reply, status: changed ? "review" : undefined });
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

// ------------------------------------------------------------ comments

let pendingComment: { x: number; y: number } | null = null;

/** Opens or closes the comments panel; pins follow it. */
function setCommentsOpen(open: boolean): void {
  commentsPanel.classList.toggle("hidden", !open);
  commentsToggle.classList.toggle("active", open);
  commentsToggle.setAttribute("aria-expanded", String(open));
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
  const item = pin.dataset.commentId
    ? commentsPanel.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(pin.dataset.commentId)}"]`)
    : null;
  if (!item) return;
  item.scrollIntoView({ block: "nearest" });
  item.classList.add("flash");
  window.setTimeout(() => item.classList.remove("flash"), 1200);
});

// ------------------------------------------------------------ dock extras

const shortcutsSheet = createShortcutsSheet();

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

$<HTMLButtonElement>("#layers-toggle").addEventListener("click", (event) =>
  toggleDrawer(leftPanel, inspector, event.currentTarget as HTMLButtonElement),
);
$<HTMLButtonElement>("#inspector-toggle").addEventListener("click", (event) =>
  toggleDrawer(inspector, leftPanel, event.currentTarget as HTMLButtonElement),
);
$<HTMLButtonElement>("#shortcuts-toggle").addEventListener("click", () => shortcutsSheet.toggle());
// A tap on the canvas puts the drawers away, like a real modal would.
viewport.addEventListener("pointerdown", closeDrawers);
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeDrawers();
  if (!themePanel.classList.contains("hidden")) {
    themePanel.classList.add("hidden");
    themeToggle.setAttribute("aria-expanded", "false");
  }
});

// ------------------------------------------------------------ interactions

attachInteractions(editor, viewport, {
  focusAgent: () => {
    agentPanel.classList.remove("hidden");
    $<HTMLButtonElement>("#agent-toggle").classList.add("active");
    agentInput.focus();
  },
  save: saveFile,
  open: () => fileInput.click(),
  shortcuts: () => shortcutsSheet.toggle(),
  fit: () => {
    const view = fitView(editor.doc, computeLayout(editor.doc), viewport.clientWidth, viewport.clientHeight);
    Object.assign(editor.view, view);
    editor.emit();
  },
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
    const hit = hitTest(computeLayout(editor.doc), editor.doc, world.x, world.y);
    const found = hit?.node.id ?? null;
    if (found !== editor.hoverId) {
      editor.hoverId = found;
      scheduleRender();
    }
  });
});viewport.addEventListener("pointerleave", () => {
  if (editor.hoverId !== null) {
    editor.hoverId = null;
    scheduleRender();
  }
});

// ------------------------------------------------------------ start

Object.assign(editor.view, fitView(editor.doc, computeLayout(editor.doc), viewport.clientWidth, viewport.clientHeight));
renderMessages();
render();
