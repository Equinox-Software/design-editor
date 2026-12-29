// The Projects tab and its wizard. A project is a workspace folder of .slate
// designs in the server workspace (see project-server.ts): the tab lists
// projects, opens their files and follows the active one, shows each
// workspace's git history and the codebase it is connected to, and the wizard
// creates a project from a template or imports one from git or a local folder.

import { brandMarkSrc } from "../../ui/brand.ts";
import { FRAMEWORKS, frameworkLabel, type Framework } from "../../core/components.ts";
import { alertBox, say, type Toast } from "../../ui/alert.ts";
import { devices } from "../../core/devices.ts";
import { showGlyph } from "../../ui/glyphs.ts";
import { highlightHtml } from "../../exchange/highlight.ts";
import { isLook, LOOKS, type Look } from "../../core/looks.ts";
import { skeleton } from "../../ui/skeleton.ts";

export interface ProjectFile {
  path: string;
  name: string;
  size: number;
  modified: number;
}

export interface CodebaseInfo {
  path: string;
  name: string;
  connectedAt: string;
  exists: boolean;
}

export interface ProjectInfo {
  name: string;
  path: string;
  files: ProjectFile[];
  codebase?: CodebaseInfo | null;
  liveUrl?: string | null;
  /** Component framework of the project settings; null until chosen. */
  framework?: Framework | null;
  /** UI library its designs are shown in the look of. */
  look?: Look | null;
  /** Epics, projects, pages and queries its designs are tracked against. */
  tracking?: string[];
}

export interface CodeScreen {
  id: string;
  name: string;
  module: string;
  kind: "page" | "form" | "react";
  file: string;
}

export interface CodeScreens {
  screens: CodeScreen[];
  languages: string[];
}

export interface CodeDesign {
  design: string;
  failed: Array<{ name: string; reason: string }>;
}

/** How screens are drawn from code. */
export interface CodeOptions {
  lang: string;
  width: number;
  height: number;
}

export interface ProjectTemplate {
  id: string;
  label: string;
  description?: string;
}

export interface ProjectsPayload {
  root: string;
  templates: ProjectTemplate[];
  projects: ProjectInfo[];
}

export interface BrowseResult {
  path: string;
  parent: string | null;
  dirs: Array<{ name: string; path: string }>;
}

export interface HistoryEntry {
  hash: string;
  short: string;
  subject: string;
  author: string;
  date: string;
}

export interface CommitDetail {
  entry: HistoryEntry;
  files: Array<{ path: string; additions: number; deletions: number }>;
  patch: string;
}

export interface SaveResult {
  saved: boolean;
  project: string;
  path: string;
  version?: HistoryEntry | null;
  /** Names the saved content, for the next save to build on. */
  content: string;
}

export type WizardMode = "new" | "codebase" | "git" | "folder";

export interface ProjectHooks {
  /** A project file was opened: the editor should show it. */
  openFile: (project: string, path: string, text: string, version: string | null) => void;
  /** The file currently open, highlighted in the list. */
  active: () => { project: string; path: string } | null;
  toast: Toast;
  /** Screens were drawn from code: a new design for `path`, or more screens for the open one. */
  openCode?: (project: string, path: string, result: CodeDesign, mode: "open" | "add") => void;
  code?: {
    options: () => CodeOptions;
    /** The viewport of the preview, which app pages are drawn for. */
    device: () => string;
    change: (options: { lang?: string; device?: string }) => void;
  };
  openLive?: (url: string) => void;
  /** The line about the repository a project is pushed to. */
  gitRow?: (project: string) => HTMLElement;
  /** The look of a project was changed. */
  lookChanged?: (project: string, look: Look | null) => void;
  /** Shows how a file was in an older version, next to how it is now. */
  compareVersion?: (project: string, path: string, entry: HistoryEntry, text: string) => void;
  /** Called before the project framework changes; false keeps the old one. */
  confirmFrameworkChange?: (project: ProjectInfo, framework: Framework) => Promise<boolean>;
  /** Called after the project list was loaded or changed. */
  onProjects?: (projects: ProjectInfo[]) => void;
}

export interface ProjectsView {
  /** Called when the Projects tab becomes visible. */
  show(): void;
  /** Fetches the workspace and re-renders the list. */
  reload(): Promise<void>;
  /** Opens the new/import wizard. */
  openWizard(mode?: WizardMode): void;
  /** The look chosen for a project; null when there is none. */
  lookOf(project: string): Promise<Look | null>;
  setLook(project: string, look: Look | null): Promise<void>;
}

export interface ProjectsOptions {
  /** Fetch implementation; injectable so tests can fake the server. */
  request?: typeof fetch;
}

// Paths are relative to the page, so the editor also works behind a path prefix.
const projectUrl = (project: string, suffix = ""): string => `api/projects/${encodeURIComponent(project)}${suffix}`;
const fileUrl = (project: string, path: string): string => `${projectUrl(project)}/file?path=${encodeURIComponent(path)}`;

/** Chooses the UI library designs are shown in the look of; `unset` names what no choice means. */
export function lookSelect(value: Look | null, change: (look: Look | null) => void, unset: string | null = "Not set"): HTMLSelectElement {
  const select = el("select", "look-select");
  for (const { id, label } of [...(unset === null ? [] : [{ id: "", label: unset }]), ...LOOKS]) {
    const option = el("option", undefined, label);
    option.value = id;
    select.append(option);
  }
  select.value = value ?? "";
  select.addEventListener("change", () => change(isLook(select.value) ? select.value : null));
  return select;
}

/** The file on the server is not the one a save was based on. */
export class SaveConflict extends Error {}

/**
 * Writes one design back to its project; the server commits it as a version.
 * `base` is the version it was read as, null when the file must not exist yet,
 * and undefined to overwrite whatever is there.
 */
export async function saveProjectFile(project: string, path: string, text: string, base?: string | null, note = "", request: typeof fetch = fetch): Promise<SaveResult> {
  return apiRequest<SaveResult>(request, `${fileUrl(project, path)}${note ? `&note=${encodeURIComponent(note)}` : ""}`, { method: "PUT", body: text, ...(base === undefined ? {} : { headers: { "x-slate-base": base ?? "none" } }) });
}

export async function readProjectFile(project: string, path: string, request: typeof fetch = fetch): Promise<{ text: string; version: string | null }> {
  const response = await request(fileUrl(project, path));
  return { version: response.headers.get("x-slate-version"), text: await readResponse<string>(response) };
}

/** Saves the component framework chosen in the project settings. */
export async function setProjectFramework(project: string, framework: Framework, request: typeof fetch = fetch): Promise<ProjectInfo> {
  return apiRequest<ProjectInfo>(request, projectUrl(project, "/framework"), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ framework }),
  });
}

/** Draws screens of the connected codebase again. */
export async function drawCodeScreens(project: string, ids: string[], { lang, width, height }: CodeOptions, name: string, request: typeof fetch = fetch): Promise<CodeDesign> {
  return apiRequest<CodeDesign>(request, projectUrl(project, "/screens"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ids, lang, width, height, name }),
  });
}

export async function apiRequest<T>(request: typeof fetch, path: string, init?: RequestInit): Promise<T> {
  return readResponse<T>(await request(path, init));
}

async function readResponse<T>(response: Response): Promise<T> {
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`.trim();
    if (type.includes("application/json")) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (body?.error) message = body.error;
    }
    if (response.status === 409) throw new SaveConflict(message);
    throw new Error(message);
  }
  return (type.includes("application/json") ? await response.json() : await response.text()) as T;
}

const folderName = (path: string): string => path.split(/[/\\]/).filter(Boolean).pop() ?? "";

const message = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const ICON_PATHS = {
  file: "M4.2 1.8h5l3 3v9.4H4.2zM9.2 1.8v3h3",
  folder: "M1.8 12.6V3.6c0-.5.4-.9.9-.9h3.4l1.5 1.7h5.7c.5 0 .9.4.9.9v7.3c0 .5-.4.9-.9.9H2.7a.9.9 0 0 1-.9-.9z",
  refresh: "M13.2 8a5.2 5.2 0 1 1-1.5-3.6M13.2 2.4v3.2H10",
  history: "M8 2.2a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 8 2.2zM8 4.8V8l2.1 1.4",
};

function icon(name: keyof typeof ICON_PATHS, className = "projects-icon"): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICON_PATHS[name]);
  svg.appendChild(path);
  return svg;
}

function projectInitial(name: string): string {
  return (name.match(/[A-Za-z0-9]/)?.[0] ?? name.trim().charAt(0) ?? "#").toUpperCase();
}

function isFileProtocol(): boolean {
  return typeof location !== "undefined" && location.protocol === "file:";
}

function field(label: string, control: HTMLElement): HTMLElement {
  const wrap = el("label", "wizard-field");
  wrap.appendChild(el("span", "wizard-label", label));
  wrap.appendChild(control);
  return wrap;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "2 min ago" for history rows; `now` is injectable for tests. */
export function formatRelativeDate(iso: string, now: number = Date.now()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return new Date(time).toLocaleDateString();
}

// ------------------------------------------------------------ folder browser

interface FolderBrowser {
  element: HTMLElement;
  /** The folder currently shown, or null while loading or after an error. */
  path: () => string | null;
}

/** The shared folder picker: a path bar, an up button and the folder list. */
function createFolderBrowser(request: typeof fetch, initial: string, onNavigate?: (path: string) => void): FolderBrowser {
  const element = el("div", "folder-browser");
  let folder: BrowseResult | null = null;
  let error: string | null = null;

  const browse = async (path: string): Promise<void> => {
    error = null;
    try {
      folder = await apiRequest<BrowseResult>(request, `api/fs/browse?path=${encodeURIComponent(path)}`);
      onNavigate?.(folder.path);
    } catch (cause) {
      error = message(cause);
    }
    render();
  };

  const render = (): void => {
    element.replaceChildren();
    const bar = el("div", "folder-bar");
    const up = el("button", "ghost-btn");
    showGlyph(up, "up", "Up", "One folder up");
    up.type = "button";
    up.disabled = !folder?.parent;
    up.addEventListener("click", () => {
      if (folder?.parent) void browse(folder.parent);
    });
    const path = el("input", "folder-path") as HTMLInputElement;
    path.value = folder?.path ?? "";
    path.spellcheck = false;
    path.setAttribute("aria-label", "Folder path");
    path.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      void browse(path.value);
    });
    bar.append(up, path);
    element.appendChild(bar);

    if (error) {
      element.appendChild(alertBox("error", error));
      return;
    }
    if (!folder) {
      element.appendChild(skeleton("folders"));
      return;
    }
    const dirs = el("div", "folder-list");
    if (folder.dirs.length === 0) dirs.appendChild(el("div", "projects-note", "No subfolders - use this folder."));
    for (const dir of folder.dirs) {
      const row = el("button", "folder-row", dir.name);
      row.type = "button";
      row.addEventListener("click", () => void browse(dir.path));
      dirs.appendChild(row);
    }
    element.appendChild(dirs);
  };

  void browse(initial);
  return { element, path: () => folder?.path ?? null };
}

// ------------------------------------------------------------------ the view

export function createProjectsView(container: HTMLElement, hooks: ProjectHooks, options: ProjectsOptions = {}): ProjectsView {
  const fetcher = options.request ?? fetch;
  let payload: ProjectsPayload | null = null;
  let error: string | null = null;
  let loading = false;
  let pending: Promise<void> | null = null;

  /** Workspaces whose history is unfolded, and the fetched histories. */
  const historyOpen = new Set<string>();
  const historyEntries = new Map<string, HistoryEntry[]>();

  const openProjectFile = async (project: string, path: string): Promise<void> => {
    try {
      const { text, version } = await readProjectFile(project, path, fetcher);
      hooks.openFile(project, path, text, version);
    } catch (cause) {
      hooks.toast(`Could not open ${project}/${path}: ${message(cause)}`, "error");
    }
  };

  const changeFramework = async (project: ProjectInfo, framework: Framework, select: HTMLSelectElement): Promise<void> => {
    const previous = project.framework ?? "mui";
    if (framework === previous) return;
    const confirmed = hooks.confirmFrameworkChange ? await hooks.confirmFrameworkChange(project, framework) : true;
    if (!confirmed) {
      select.value = previous;
      return;
    }
    select.disabled = true;
    try {
      await setProjectFramework(project.name, framework, fetcher);
      hooks.toast(`Framework of ${project.name} set to ${frameworkLabel(framework)}`, "success");
      await reload();
    } catch (cause) {
      select.disabled = false;
      select.value = previous;
      hooks.toast(`Could not change the framework: ${message(cause)}`, "error");
    }
  };

  // -------------------------------------------------------------- history

  const renderHistoryList = (name: string, entries: HistoryEntry[]): HTMLElement => {
    if (entries.length === 0) return el("div", "projects-note", "No versions yet - saving a design commits it here.");
    const list = el("ol", "history-list");
    for (const entry of entries) {
      const item = el("li", "history-entry");
      const row = el("div", "history-row");
      const main = el("div", "history-main");
      main.append(
        el("span", "history-hash", entry.short),
        el("span", "history-subject", entry.subject),
        el("span", "history-date", formatRelativeDate(entry.date)),
      );
      const actions = el("div", "history-actions");
      row.append(main);

      const body = el("pre", "history-diff");
      body.hidden = true;
      let loaded = false;
      const diff = el("button", "link-btn");
      showGlyph(diff, "diff", "Diff", "Show the changed lines");
      diff.type = "button";
      diff.setAttribute("aria-expanded", "false");
      diff.addEventListener("click", () => {
        const opening = body.hidden;
        body.hidden = !opening;
        diff.setAttribute("aria-expanded", String(opening));
        if (!opening || loaded) return;
        loaded = true;
        body.replaceChildren(skeleton("diff"));
        void apiRequest<CommitDetail>(fetcher, projectUrl(name, `/history/${entry.hash}`)).then(
          (detail) => {
            if (detail.patch) body.innerHTML = highlightHtml(detail.patch, "diff");
            else body.textContent = "No textual changes (binary or empty file).";
          },
          (cause) => {
            say(body, message(cause), "error");
          },
        );
      });

      const restore = el("button", "link-btn danger");
      restore.type = "button";
      showGlyph(restore, "restore", `Restore version ${entry.short}`, "Restore: brings all files of this version back");
      restore.addEventListener("click", () => {
        if (!restore.classList.contains("armed")) {
          restore.classList.add("armed");
          restore.textContent = "Confirm";
          restore.setAttribute("aria-label", `Confirm restoring version ${entry.short}`);
          return;
        }
        restore.disabled = true;
        restore.textContent = "Restoring…";
        void apiRequest(fetcher, projectUrl(name, `/history/${entry.hash}/restore`), { method: "POST" }).then(
          async () => {
            hooks.toast(`Restored ${entry.short} in ${name}`, "success");
            historyEntries.delete(name);
            await reload();
            const active = hooks.active();
            if (active?.project === name) await openProjectFile(active.project, active.path);
          },
          (cause) => {
            restore.disabled = false;
            restore.classList.remove("armed");
            showGlyph(restore, "restore", `Restore version ${entry.short}`);
            hooks.toast(`Could not restore: ${message(cause)}`, "error");
          },
        );
      });

      const file = hooks.active();
      if (hooks.compareVersion && file?.project === name) {
        const compare = el("button", "link-btn");
        compare.type = "button";
        showGlyph(compare, "compare", "Compare", `Show ${file.path} as it was then next to the open design`);
        compare.addEventListener("click", () => {
          void apiRequest<string>(fetcher, projectUrl(name, `/history/${entry.hash}/file?path=${encodeURIComponent(file.path)}`)).then(
            (text) => hooks.compareVersion!(name, file.path, entry, text),
            (cause) => hooks.toast(message(cause), "error"),
          );
        });
        actions.append(compare);
      }
      actions.append(diff, restore);
      row.append(actions);
      item.append(row, body);
      list.appendChild(item);
    }
    return list;
  };

  /** Fills a history holder from the cache, or fetches it first. */
  const historyInto = (target: HTMLElement, name: string): void => {
    const cached = historyEntries.get(name);
    if (cached) {
      target.replaceChildren(renderHistoryList(name, cached));
      return;
    }
    target.replaceChildren(skeleton("history"));
    void apiRequest<{ entries: HistoryEntry[] }>(fetcher, projectUrl(name, "/history")).then(
      (result) => {
        historyEntries.set(name, result.entries);
        target.replaceChildren(renderHistoryList(name, result.entries));
      },
      (cause) => {
        target.replaceChildren(alertBox("error", `Could not load history: ${message(cause)}`));
      },
    );
  };

  // -------------------------------------------------------------- codebase

  const disconnectCodebase = async (name: string): Promise<void> => {
    try {
      await apiRequest(fetcher, projectUrl(name, "/codebase"), { method: "DELETE" });
      hooks.toast(`Disconnected the codebase from ${name}`);
      await reload();
    } catch (cause) {
      hooks.toast(`Could not disconnect: ${message(cause)}`, "error");
    }
  };

  const openCodebasePicker = (name: string, initial: string): void => {
    const dialog = el("dialog", "wizard codebase-picker") as HTMLDialogElement;
    dialog.setAttribute("aria-label", `Connect a codebase to ${name}`);

    const head = el("header", "wizard-head");
    head.appendChild(el("h2", "wizard-title", "Connect codebase"));
    const close = el("button", "icon-btn", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    head.appendChild(close);
    dialog.appendChild(head);

    const body = el("div", "wizard-body");
    const browser = createFolderBrowser(fetcher, initial);
    body.appendChild(browser.element);
    dialog.appendChild(body);

    const foot = el("footer", "wizard-foot");
    const status = el("span", "wizard-status");
    const cancel = el("button", "ghost-btn", "Cancel");
    cancel.type = "button";
    const connect = el("button", "primary-btn", "Connect");
    connect.type = "button";
    foot.append(status, cancel, connect);
    dialog.appendChild(foot);

    const dismiss = (): void => {
      if (dialog.open) dialog.close();
      dialog.remove();
    };
    close.addEventListener("click", dismiss);
    cancel.addEventListener("click", dismiss);
    dialog.addEventListener("close", () => dialog.remove());

    connect.addEventListener("click", () => {
      const path = browser.path();
      if (!path) {
        say(status, "Pick a folder first", "warning");
        return;
      }
      connect.disabled = true;
      say(status, "Connecting…");
      void apiRequest<ProjectInfo>(fetcher, projectUrl(name, "/codebase"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path }),
      }).then(
        async () => {
          dismiss();
          hooks.toast(`Connected ${path}`, "success");
          await reload();
        },
        (cause) => {
          connect.disabled = false;
          say(status, message(cause), "error");
        },
      );
    });

    document.body.appendChild(dialog);
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    window.setTimeout(() => dialog.querySelector<HTMLInputElement>(".folder-path")?.focus(), 0);
  };

  // -------------------------------------------------------- screens in code

  interface CodeState {
    isOpen: boolean;
    isLoading: boolean;
    found: CodeScreens | null;
    error: string | null;
    filter: string;
    picked: Set<string>;
    openModules: Set<string>;
    /** Where the list is shown; replaced whenever the projects are drawn again. */
    holder: HTMLElement | null;
  }
  const codeStates = new Map<string, CodeState>();
  const codeState = (name: string): CodeState => {
    let state = codeStates.get(name);
    if (!state) codeStates.set(name, (state = { isOpen: false, isLoading: false, found: null, error: null, filter: "", picked: new Set(), openModules: new Set(), holder: null }));
    return state;
  };

  const renderCode = (holder: HTMLElement, project: ProjectInfo): void => {
    const state = codeState(project.name);
    state.holder = holder;
    const button = (label: string, className: string, run: () => void): HTMLButtonElement => {
      const element = el("button", className, label);
      element.type = "button";
      element.addEventListener("click", run);
      return element;
    };
    const load = async (isFresh: boolean): Promise<void> => {
      state.isLoading = true;
      state.error = null;
      renderCode(state.holder!, project);
      try {
        const { lang } = hooks.code!.options();
        state.found = await apiRequest<CodeScreens>(fetcher, projectUrl(project.name, `/screens?lang=${lang}${isFresh ? "&fresh=1" : ""}`));
        const known = new Set(state.found.screens.map((screen) => screen.id));
        for (const id of state.picked) if (!known.has(id)) state.picked.delete(id);
      } catch (cause) {
        state.error = message(cause);
      }
      state.isLoading = false;
      renderCode(state.holder!, project);
    };

    const toggle = button("Screens in code", "code-toggle", () => {
      state.isOpen = !state.isOpen;
      renderCode(holder, project);
    });
    toggle.setAttribute("aria-expanded", String(state.isOpen));
    if (state.found) toggle.appendChild(el("small", "", String(state.found.screens.length)));
    holder.replaceChildren(toggle);
    if (!state.isOpen) return;
    if (state.error) holder.append(alertBox("error", state.error, button("Try again", "ghost-btn small", () => void load(true))));
    if (!state.found) {
      if (state.isLoading) holder.append(skeleton("code-screens"));
      else if (!state.error) void load(false);
      return;
    }
    const { screens, languages } = state.found;
    if (screens.length === 0) {
      holder.append(el("div", "projects-note", "No screens found. Slate reads Tabris pages and dialogs written in Java, JSONForms ui schemas, and React components in TSX/JSX files."), button("Look again", "ghost-btn small", () => void load(true)));
      return;
    }

    const filter = el("input", "code-filter");
    Object.assign(filter, { type: "search", placeholder: `Filter ${screens.length} screens`, value: state.filter, spellcheck: false });
    filter.setAttribute("aria-label", "Filter screens");
    const list = el("div", "code-list");
    const foot = el("div", "code-foot");

    const choice = (label: string, value: string, entries: Array<[string, string]>, run: (value: string) => void): HTMLSelectElement => {
      const select = el("select");
      select.setAttribute("aria-label", label);
      select.title = label;
      select.append(...entries.map(([id, text]) => new Option(text, id, false, id === value)));
      select.addEventListener("change", () => run(select.value));
      return select;
    };
    const { lang, width, height } = hooks.code!.options();
    const sizes = devices().map(({ id, label, w, h }): [string, string] => [id, `${label}, ${w} × ${h}`]);
    const picked = hooks.code!.device();
    const device = picked === "custom" || sizes.some(([id]) => id === picked) ? picked : sizes[0][0];
    if (device === "custom") sizes.push(["custom", `Custom, ${width} × ${height}`]);
    const names = new Intl.DisplayNames(["en"], { type: "language" });
    const allLanguages = [...new Set([...languages, "en", lang])].sort();
    const bar = el("div", "code-options");
    bar.append(
      choice("Language of the texts", lang, allLanguages.map((id) => [id, names.of(id) ?? id]), (value) => {
        hooks.code!.change({ lang: value });
        void load(false);
      }),
      choice("Screen size for app pages", device, sizes, (value) => hooks.code!.change({ device: value })),
      button("↻", "icon-btn", () => void load(true)),
    );
    bar.lastElementChild!.setAttribute("aria-label", "Look for new screens");
    bar.lastElementChild!.setAttribute("title", "Look for new screens");

    const draw = async (ids: string[], mode: "open" | "add"): Promise<void> => {
      for (const element of foot.querySelectorAll("button")) element.disabled = true;
      foot.prepend(el("span", "projects-note", `Drawing ${ids.length} ${ids.length === 1 ? "screen" : "screens"}…`));
      try {
        const result = await drawCodeScreens(project.name, ids, hooks.code!.options(), project.name, fetcher);
        const taken = new Set(project.files.map((file) => file.path));
        let path = "screens.slate";
        for (let count = 2; taken.has(path); count += 1) path = `screens-${count}.slate`;
        hooks.openCode?.(project.name, path, result, mode);
      } catch (cause) {
        hooks.toast(`Could not draw the screens: ${message(cause)}`, "error");
      }
      renderFoot();
    };
    const renderFoot = (): void => {
      const count = state.picked.size;
      const ids = (): string[] => screens.filter((screen) => count === 0 || state.picked.has(screen.id)).map((screen) => screen.id);
      const add = button("Add to canvas", "ghost-btn small", () => void draw(ids(), "add"));
      add.disabled = count === 0;
      add.title = "Adds the chosen screens to the open design";
      foot.replaceChildren(button(count === 0 ? `Open all ${screens.length}` : `Open ${count}`, "primary-btn small", () => void draw(ids(), "open")), add);
      if (count > 0) {
        foot.appendChild(
          button("Clear", "link-btn", () => {
            state.picked.clear();
            renderList();
            renderFoot();
          }),
        );
      }
    };
    const renderList = (): void => {
      const wanted = state.filter.trim().toLowerCase();
      const modules = new Map<string, CodeScreen[]>();
      for (const screen of screens) {
        if (wanted && !`${screen.module} ${screen.name}`.toLowerCase().includes(wanted)) continue;
        modules.set(screen.module, [...(modules.get(screen.module) ?? []), screen]);
      }
      list.replaceChildren(
        ...[...modules].map(([module, entries]) => {
          const group = el("details", "code-module");
          group.open = Boolean(wanted) || modules.size === 1 || state.openModules.has(module);
          group.addEventListener("toggle", () => {
            if (group.open) state.openModules.add(module);
            else state.openModules.delete(module);
          });
          const head = el("summary");
          const all = el("input");
          all.type = "checkbox";
          all.setAttribute("aria-label", `Choose all of ${module}`);
          const chosen = entries.filter((screen) => state.picked.has(screen.id)).length;
          all.checked = chosen === entries.length;
          all.indeterminate = chosen > 0 && chosen < entries.length;
          all.addEventListener("change", () => {
            for (const screen of entries) {
              if (all.checked) state.picked.add(screen.id);
              else state.picked.delete(screen.id);
            }
            renderList();
            renderFoot();
          });
          head.append(all, el("span", "", module), el("small", "", String(entries.length)));
          group.append(head);
          for (const screen of entries) {
            const row = el("div", "code-screen");
            const label = el("label");
            const box = el("input");
            box.type = "checkbox";
            box.checked = state.picked.has(screen.id);
            box.addEventListener("change", () => {
              if (box.checked) state.picked.add(screen.id);
              else state.picked.delete(screen.id);
              const count = entries.filter((entry) => state.picked.has(entry.id)).length;
              all.checked = count === entries.length;
              all.indeterminate = count > 0 && count < entries.length;
              renderFoot();
            });
            label.append(box, el("span", "", screen.name));
            label.title = screen.file;
            row.append(label, button("Open", "link-btn", () => void draw([screen.id], "open")));
            group.append(row);
          }
          return group;
        }),
      );
      if (modules.size === 0) list.append(el("div", "projects-note", "No screen has this name."));
    };
    filter.addEventListener("input", () => {
      state.filter = filter.value;
      renderList();
    });
    holder.append(bar, filter, list, foot);
    renderList();
    renderFoot();
  };

  const setLiveUrl = async (name: string, url: string): Promise<void> => {
    try {
      await apiRequest(fetcher, projectUrl(name, "/live"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
      await reload();
    } catch (cause) {
      hooks.toast(message(cause), "error");
    }
  };

  const setLook = async (name: string, look: Look | null): Promise<void> => {
    try {
      const updated = await apiRequest<ProjectInfo>(fetcher, projectUrl(name, "/look"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ look }) });
      if (payload) payload.projects = payload.projects.map((project) => (project.name === name ? updated : project));
      render();
      hooks.lookChanged?.(name, updated.look ?? null);
    } catch (cause) {
      hooks.toast(message(cause), "error");
    }
  };

  const renderLook = (project: ProjectInfo): HTMLElement => {
    const row = el("label", "project-look");
    row.append(el("span", "codebase-label", "Look"), lookSelect(project.look ?? null, (look) => void setLook(project.name, look)));
    return row;
  };

  /** Opens the running web app, or asks where it runs. */
  const renderLive = (project: ProjectInfo): HTMLElement => {
    const row = el("div", "project-live");
    row.appendChild(el("span", "codebase-label", "Live app"));
    const body = el("div", "project-live-value");
    const edit = (): void => {
      const form = el("form", "project-live-form");
      const input = el("input", "code-filter");
      Object.assign(input, { type: "text", placeholder: "http://localhost:3000", value: project.liveUrl ?? "", spellcheck: false });
      input.setAttribute("aria-label", `Address of the running web app of ${project.name}`);
      const save = el("button", "ghost-btn small", "Save");
      save.type = "submit";
      const cancel = el("button", "link-btn", "Cancel");
      cancel.type = "button";
      cancel.addEventListener("click", () => form.replaceWith(body));
      form.append(input, save, cancel);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        void setLiveUrl(project.name, input.value);
      });
      body.replaceWith(form);
      input.focus();
    };
    const action = el("button", project.liveUrl ? "ghost-btn small" : "link-btn", project.liveUrl ? "Open live app" : "Add live app address");
    action.type = "button";
    action.addEventListener("click", () => (project.liveUrl ? hooks.openLive?.(project.liveUrl) : edit()));
    body.append(action);
    if (project.liveUrl) {
      const address = el("code", "codebase-path project-live-url", project.liveUrl);
      address.title = project.liveUrl;
      const change = el("button", "link-btn");
      change.type = "button";
      showGlyph(change, "pencil", "Change the address");
      change.addEventListener("click", edit);
      body.append(address, change);
    }
    row.appendChild(body);
    return row;
  };

  // -------------------------------------------------------------- the list

  const render = (): void => {
    container.replaceChildren();
    const active = hooks.active();

    if (!isFileProtocol()) {
      const toolbar = el("div", "projects-toolbar");
      const actions = el("div", "projects-actions");
      const create = el("button", "primary-btn", "New project");
      create.type = "button";
      create.addEventListener("click", () => openWizard("new"));
      const importProject = el("button", "ghost-btn");
      showGlyph(importProject, "import", "Import project");
      importProject.type = "button";
      importProject.addEventListener("click", () => openWizard("git"));
      const refresh = el("button", "icon-btn projects-refresh");
      refresh.type = "button";
      refresh.title = "Refresh projects";
      refresh.setAttribute("aria-label", "Refresh projects");
      refresh.appendChild(icon("refresh"));
      refresh.addEventListener("click", () => void reload());
      actions.append(create, importProject, refresh);
      toolbar.appendChild(actions);
      container.appendChild(toolbar);
    }

    const content = el("div", "projects-content");
    container.appendChild(content);

    if (loading && !payload) {
      content.appendChild(skeleton("projects"));
      return;
    }
    if (error) {
      if (isFileProtocol()) {
        const box = el("div", "projects-offline");
        const mark = el("span", "projects-offline-mark");
        mark.setAttribute("aria-hidden", "true");
        mark.appendChild(icon("folder", "projects-icon projects-offline-icon"));
        const copy = el("div", "projects-offline-body");
        const title = el("strong", "projects-offline-title", "Projects need the local server");
        const text = el("p", "projects-offline-text", "This single-file copy works on its own. Workspace projects, versions and codebases need the Slate server - run ");
        text.append(el("code", "projects-offline-command", "bun run dev"), " and open the editor there.");
        copy.append(title, text);
        box.append(mark, copy);
        content.appendChild(box);
        return;
      }
            const retry = el("button", "ghost-btn small", "Try again");
      retry.type = "button";
      retry.addEventListener("click", () => void reload());
      content.appendChild(alertBox("error", `Could not load projects: ${error}. Is the editor running through serve.ts?`, retry));
      return;
    }
    if (!payload) return;

    const count = payload.projects.length;
    const designs = payload.projects.reduce((total, project) => total + project.files.length, 0);
    const summary = el("section", "projects-summary");
    summary.setAttribute("aria-label", "Workspace");
    const summaryTop = el("div", "projects-summary-top");
    summaryTop.appendChild(el("span", "projects-eyebrow", "Workspace"));
    const stats = el("div", "projects-stats");
    stats.append(
      el("span", "projects-count", `${count} ${count === 1 ? "project" : "projects"}`),
      el("span", "projects-stat-sep", "·"),
      el("span", "projects-design-count", `${designs} ${designs === 1 ? "design" : "designs"}`),
    );
    summaryTop.appendChild(stats);
    const rootRow = el("div", "projects-path-row");
    const rootPath = el("code", "projects-root", payload.root);
    rootPath.title = payload.root;
    rootRow.append(icon("folder", "projects-icon projects-path-icon"), rootPath);
    summary.append(summaryTop, rootRow);
    content.appendChild(summary);

    if (payload.projects.length === 0) {
      const empty = el("div", "projects-empty");
      const mark = el("img", "brand-mark projects-empty-mark") as HTMLImageElement;
      mark.src = brandMarkSrc();
      mark.alt = "";
      mark.width = 36;
      mark.height = 36;
      empty.append(
        mark,
        el("strong", "projects-empty-title", "No projects yet"),
        el("p", "projects-empty-copy", "Create one from a template, or connect the code of an app to design with its real screens."),
      );
      content.appendChild(empty);
      return;
    }

    const list = el("div", "projects-list");
    for (const project of payload.projects) {
      const isActiveProject = active?.project === project.name;
      const card = el("section", "project-card");
      card.classList.toggle("active", isActiveProject);
      const head = el("header", "project-head");
      const avatar = el("span", "project-avatar", projectInitial(project.name));
      avatar.setAttribute("aria-hidden", "true");
      const heading = el("div", "project-heading");
      const totalSize = project.files.reduce((total, file) => total + file.size, 0);
      const designMeta = `${project.files.length} ${project.files.length === 1 ? "design" : "designs"}`;
      heading.append(
        el("span", "project-name", project.name),
        el("span", "project-meta", totalSize > 0 ? `${designMeta} · ${formatSize(totalSize)}` : designMeta),
      );
      head.append(avatar, heading);
      if (isActiveProject) head.appendChild(el("span", "project-open-chip", "Open"));
      card.appendChild(head);

      if (project.files.length === 0) {
        card.appendChild(el("div", "project-empty", "No .slate designs in this project."));
      } else {
        const files = el("div", "project-files");
        for (const file of project.files) {
          const row = el("button", "project-file");
          row.type = "button";
          const isActiveFile = active?.project === project.name && active.path === file.path;
          row.classList.toggle("active", isActiveFile);
          if (isActiveFile) row.setAttribute("aria-current", "true");
          row.append(
            icon("file", "projects-icon project-file-icon"),
            el("span", "project-file-name", file.path),
            el("span", "project-file-size", formatSize(file.size)),
          );
          row.title = `${project.path}/${file.path}`;
          row.addEventListener("click", () => void openProjectFile(project.name, file.path));
          files.appendChild(row);
        }
        card.appendChild(files);
      }

      const details = el("div", "project-details");

      const settings = el("div", "project-settings");
      settings.appendChild(el("span", "codebase-label", "Framework"));
      const frameworkSelect = el("select", "project-framework") as HTMLSelectElement;
      const currentFramework = project.framework ?? "mui";
      frameworkSelect.setAttribute("aria-label", `Framework of ${project.name}`);
      frameworkSelect.title = "Project settings: the component framework the designs are built for";
      for (const entry of FRAMEWORKS) {
        const option = el("option", undefined, entry.label);
        option.value = entry.id;
        option.selected = entry.id === currentFramework;
        frameworkSelect.appendChild(option);
      }
      frameworkSelect.addEventListener("change", () => void changeFramework(project, frameworkSelect.value as Framework, frameworkSelect));
      settings.append(frameworkSelect);
      details.appendChild(settings);

      const codebase = el("div", "project-codebase");
      codebase.appendChild(el("span", "codebase-label", "Codebase"));
      const codebaseValue = el("div", "project-codebase-value");
      const connected = project.codebase;
      if (connected) {
        const path = el("code", "codebase-path", connected.path);
        path.title = connected.path;
        codebaseValue.appendChild(path);
        if (!connected.exists) codebaseValue.appendChild(el("span", "codebase-missing", "missing"));
        const rowActions = el("span", "project-row-actions");
        const change = el("button", "link-btn");
        change.type = "button";
        showGlyph(change, "pencil", "Change", "Choose another folder");
        change.addEventListener("click", () => openCodebasePicker(project.name, connected.path));
        const remove = el("button", "link-btn danger");
        remove.type = "button";
        showGlyph(remove, "unlink", "Disconnect", "Disconnect the codebase");
        remove.addEventListener("click", () => void disconnectCodebase(project.name));
        rowActions.append(change, remove);
        codebaseValue.appendChild(rowActions);
      } else {
        const connect = el("button", "ghost-btn small", "Connect codebase");
        connect.type = "button";
        connect.addEventListener("click", () => openCodebasePicker(project.name, ""));
        codebaseValue.appendChild(connect);
      }
      codebase.appendChild(codebaseValue);
      details.appendChild(codebase);

      if (connected?.exists && hooks.code) {
        const screens = el("div", "project-code");
        renderCode(screens, project);
        details.appendChild(screens);
      }
      details.appendChild(renderLook(project));
      if (hooks.openLive) details.appendChild(renderLive(project));

      if (hooks.gitRow) card.appendChild(hooks.gitRow(project.name));

      const versions = el("div", "project-history");
      const historyButton = el("button", "history-toggle");
      historyButton.type = "button";
      historyButton.append(icon("history", "projects-icon history-toggle-icon"), el("span", "history-toggle-label", "History"));
      historyButton.setAttribute("aria-expanded", String(historyOpen.has(project.name)));
      const holder = el("div", "history-holder");
      historyButton.addEventListener("click", () => {
        if (historyOpen.has(project.name)) {
          historyOpen.delete(project.name);
          holder.remove();
          card.classList.remove("history-open");
          historyButton.setAttribute("aria-expanded", "false");
          return;
        }
        historyOpen.add(project.name);
        card.classList.add("history-open");
        historyButton.setAttribute("aria-expanded", "true");
        versions.appendChild(holder);
        historyInto(holder, project.name);
      });
      versions.appendChild(historyButton);
      details.appendChild(versions);
      if (historyOpen.has(project.name)) {
        card.classList.add("history-open");
        versions.appendChild(holder);
        historyInto(holder, project.name);
      }

      card.appendChild(details);
      list.appendChild(card);
    }
    content.appendChild(list);
  };

  const reload = async (): Promise<void> => {
    if (pending) return pending;
    historyEntries.clear();
    if (isFileProtocol()) {
      loading = false;
      error = "local-file";
      render();
      return;
    }
    loading = true;
    error = null;
    render();
    pending = (async () => {
      try {
        payload = await apiRequest<ProjectsPayload>(fetcher, "api/projects");
        hooks.onProjects?.(payload.projects);
      } catch (cause) {
        error = message(cause);
      } finally {
        loading = false;
        pending = null;
        render();
      }
    })();
    return pending;
  };

  // -------------------------------------------------------------- the wizard

  let closeWizard: (() => void) | null = null;

  const openWizard = (initial: WizardMode = "new"): void => {
    closeWizard?.();
    let mode = initial;
    let busy = false;
    let browser: FolderBrowser | null = null;
    let selectedTemplate = payload?.templates.find((template) => template.id === "blank")?.id ?? payload?.templates[0]?.id ?? "blank";
    let importTemplate = "";

    const backdrop = el("div", "wizard-backdrop");
    const dialog = el("form", "wizard");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "Project wizard");

    const head = el("header", "wizard-head");
    head.appendChild(el("h2", "wizard-title", "Project"));
    const close = el("button", "icon-btn", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    head.appendChild(close);
    dialog.appendChild(head);

    const modes = el("div", "wizard-modes seg");
    const MODES: Array<{ id: WizardMode; label: string }> = [
      { id: "new", label: "New project" },
      { id: "codebase", label: "From code" },
      { id: "git", label: "From git" },
      { id: "folder", label: "Copy folder" },
    ];
    for (const entry of MODES) {
      const button = el("button", "seg-btn", entry.label);
      button.type = "button";
      button.dataset.mode = entry.id;
      button.addEventListener("click", () => {
        if (busy || mode === entry.id) return;
        mode = entry.id;
        renderWizard();
      });
      modes.appendChild(button);
    }
    dialog.appendChild(modes);

    const body = el("div", "wizard-body");
    dialog.appendChild(body);

    const foot = el("footer", "wizard-foot");
    const status = el("span", "wizard-status");
    const cancel = el("button", "ghost-btn", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => closeWizard?.());
    const go = el("button", "primary-btn", "Create project");
    go.type = "submit";
    foot.append(status, cancel, go);
    dialog.appendChild(foot);

    const setStatus = (text: string, isError = false): void => {
      say(status, text, isError ? "error" : null);
    };

    const nameInput = (value: string): HTMLInputElement => {
      const input = el("input", "wizard-input") as HTMLInputElement;
      input.name = "name";
      input.value = value;
      input.placeholder = "Project name";
      input.spellcheck = false;
      return input;
    };

    /** An imported workspace can start with a design from a template too. */
    const appendImportTemplate = (): void => {
      const templates = payload?.templates ?? [];
      if (templates.length === 0) return;
      const select = el("select", "wizard-input") as HTMLSelectElement;
      select.id = "wizard-import-template";
      const none = el("option", undefined, "No starter design") as HTMLOptionElement;
      none.value = "";
      select.appendChild(none);
      for (const template of templates) {
        const option = el("option", undefined, template.label) as HTMLOptionElement;
        option.value = template.id;
        select.appendChild(option);
      }
      select.value = importTemplate;
      select.addEventListener("change", () => {
        importTemplate = select.value;
      });
      body.appendChild(field("Starter design (optional)", select));
    };

    let wizardLook: Look | null = null;
    const renderWizard = (): void => {
      for (const button of modes.querySelectorAll<HTMLButtonElement>("button")) {
        button.classList.toggle("active", button.dataset.mode === mode);
        button.disabled = busy;
      }
      body.replaceChildren();
      go.textContent = mode === "new" ? "Create project" : mode === "git" ? "Clone project" : mode === "codebase" ? "Connect code" : "Import folder";

      if (mode === "new") {
        const name = nameInput("");
        name.id = "wizard-new-name";
        body.appendChild(field("Project name", name));

        const templates = payload?.templates ?? [{ id: "blank", label: "Blank design", description: "" }];
        if (!templates.some((template) => template.id === selectedTemplate)) selectedTemplate = templates[0]?.id ?? "blank";
        const wrap = el("div", "wizard-field");
        wrap.appendChild(el("span", "wizard-label", "Starter template"));
        const grid = el("div", "template-grid");
        grid.id = "wizard-template";
        grid.setAttribute("role", "radiogroup");
        grid.setAttribute("aria-label", "Starter template");
        for (const template of templates) {
          const card = el("button", "template-card");
          card.type = "button";
          card.dataset.template = template.id;
          card.setAttribute("role", "radio");
          card.setAttribute("aria-checked", String(template.id === selectedTemplate));
          card.append(el("span", "template-label", template.label));
          if (template.description) card.append(el("span", "template-desc", template.description));
          card.addEventListener("click", () => {
            selectedTemplate = template.id;
            for (const other of grid.querySelectorAll<HTMLElement>(".template-card")) {
              other.setAttribute("aria-checked", String(other.dataset.template === selectedTemplate));
            }
          });
          grid.appendChild(card);
        }
        wrap.appendChild(grid);
        body.appendChild(wrap);
        window.setTimeout(() => name.focus(), 0);
      } else if (mode === "git") {
        const url = el("input", "wizard-input") as HTMLInputElement;
        url.id = "wizard-git-url";
        url.placeholder = "https://github.com/owner/repo.git";
        url.spellcheck = false;
        body.appendChild(field("Repository URL", url));
        const name = nameInput("");
        name.placeholder = "Optional - the repository's name";
        body.appendChild(field("Project name", name));
        appendImportTemplate();
        window.setTimeout(() => url.focus(), 0);
      } else {
        body.appendChild(
          el(
            "p",
            "wizard-hint",
            mode === "codebase"
              ? "Pick the folder of an app. Nothing in it is copied or changed: Slate reads its screens (Java pages and JSONForms) and keeps the designs in a workspace of its own."
              : "Copies a folder of designs into the workspace.",
          ),
        );
        if (!browser) {
          browser = createFolderBrowser(fetcher, "", (path) => {
            const input = dialog.querySelector<HTMLInputElement>("#wizard-folder-name");
            if (input) input.value = folderName(path);
          });
        }
        body.appendChild(browser.element);
        const name = nameInput(folderName(browser.path() ?? ""));
        name.id = "wizard-folder-name";
        body.appendChild(field("Project name", name));
        if (mode === "codebase") {
          const live = el("input", "wizard-input");
          Object.assign(live, { id: "wizard-live-url", placeholder: "http://localhost:3000", spellcheck: false });
          body.appendChild(field("Address of the running web app (optional)", live));
        } else appendImportTemplate();
        window.setTimeout(() => browser?.element.querySelector<HTMLButtonElement>(".folder-row")?.focus(), 0);
      }
      body.appendChild(field("Look (optional)", lookSelect(wizardLook, (look) => (wizardLook = look))));
    };

    dialog.addEventListener("submit", (event) => {
      event.preventDefault();
      if (busy) return;
      void (async () => {
        busy = true;
        go.disabled = true;
        setStatus("");
        try {
          const name = dialog.querySelector<HTMLInputElement>('input[name="name"]')?.value.trim() ?? "";
          let project: ProjectInfo;
          if (mode === "new") {
            setStatus("Creating…");
            project = await apiRequest<ProjectInfo>(fetcher, "api/projects", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ name, template: selectedTemplate }),
            });
          } else if (mode === "git") {
            const url = dialog.querySelector<HTMLInputElement>("#wizard-git-url")?.value.trim() ?? "";
            if (!url) throw new Error("Paste a repository URL first.");
            setStatus("Cloning…");
            project = await apiRequest<ProjectInfo>(fetcher, "api/projects/import", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ kind: "git", url, name: name || undefined, template: importTemplate || undefined }),
            });
          } else {
            const path = browser?.path();
            if (!path) throw new Error("Pick a folder first.");
            const liveUrl = dialog.querySelector<HTMLInputElement>("#wizard-live-url")?.value.trim();
            setStatus(mode === "codebase" ? "Connecting…" : "Copying…");
            project = await apiRequest<ProjectInfo>(fetcher, "api/projects/import", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(mode === "codebase" ? { kind: "codebase", path, name: name || undefined, liveUrl: liveUrl || undefined } : { kind: "folder", path, name: name || undefined, template: importTemplate || undefined }),
            });
          }
          if (wizardLook) await apiRequest(fetcher, projectUrl(project.name, "/look"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ look: wizardLook }) });
          hooks.toast(`Created ${project.name}`, "success");
          closeWizard?.();
          if (mode === "codebase") {
            codeState(project.name).isOpen = true;
            codeStates.get(project.name)!.found = await apiRequest<CodeScreens>(fetcher, projectUrl(project.name, `/screens?lang=${hooks.code?.options().lang ?? "en"}`)).catch(() => null);
          }
          await reload();
          const first = project.files[0];
          if (first) await openProjectFile(project.name, first.path);
          else if (mode !== "codebase") hooks.toast(`"${project.name}" has no .slate designs yet`);
        } catch (cause) {
          setStatus(message(cause), true);
          busy = false;
          go.disabled = false;
        }
      })();
    });

    backdrop.appendChild(dialog);
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop && !busy) closeWizard?.();
    });
    backdrop.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !busy) closeWizard?.();
    });
    document.body.appendChild(backdrop);

    closeWizard = () => {
      backdrop.remove();
      closeWizard = null;
    };
    close.addEventListener("click", () => closeWizard?.());
    renderWizard();
  };

  render();
  return {
    show(): void {
      void reload();
    },
    reload,
    openWizard,
    async lookOf(name): Promise<Look | null> {
      const known = payload ?? (await apiRequest<ProjectsPayload>(fetcher, "api/projects").catch(() => null));
      return known?.projects.find((project) => project.name === name)?.look ?? null;
    },
    setLook,
  };
}
