// The Projects tab and its wizard. A project is a workspace folder of .slate
// designs in the server workspace (see project-server.ts): the tab lists
// projects, opens their files and follows the active one, shows each
// workspace's git history and the codebase it is connected to, and the wizard
// creates a project from a template or imports one from git or a local folder.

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
}

export type WizardMode = "new" | "git" | "folder";

export interface ProjectHooks {
  /** A project file was opened: the editor should show it. */
  openFile: (project: string, path: string, text: string) => void;
  /** The file currently open, highlighted in the list. */
  active: () => { project: string; path: string } | null;
  toast: (message: string) => void;
}

export interface ProjectsView {
  /** Called when the Projects tab becomes visible. */
  show(): void;
  /** Fetches the workspace and re-renders the list. */
  reload(): Promise<void>;
  /** Opens the new/import wizard. */
  openWizard(mode?: WizardMode): void;
}

export interface ProjectsOptions {
  /** Fetch implementation; injectable so tests can fake the server. */
  request?: typeof fetch;
}

// Paths are relative to the page, so the editor also works behind a path prefix.
const projectUrl = (project: string, suffix = ""): string => `api/projects/${encodeURIComponent(project)}${suffix}`;
const fileUrl = (project: string, path: string): string => `${projectUrl(project)}/file?path=${encodeURIComponent(path)}`;

/** Writes one design back to its project; the server commits it as a version. */
export async function saveProjectFile(project: string, path: string, text: string, request: typeof fetch = fetch): Promise<SaveResult> {
  return apiRequest<SaveResult>(request, fileUrl(project, path), { method: "PUT", body: text });
}

async function apiRequest<T>(request: typeof fetch, path: string, init?: RequestInit): Promise<T> {
  const response = await request(path, init);
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`.trim();
    if (type.includes("application/json")) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (body?.error) message = body.error;
    }
    throw new Error(message);
  }
  return (type.includes("application/json") ? await response.json() : await response.text()) as T;
}

const message = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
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
    const up = el("button", "ghost-btn", "↑ Up");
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
      element.appendChild(el("div", "projects-note error", error));
      return;
    }
    if (!folder) {
      element.appendChild(el("div", "projects-note", "Loading folders…"));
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
      const text = await apiRequest<string>(fetcher, fileUrl(project, path));
      hooks.openFile(project, path, text);
    } catch (cause) {
      hooks.toast(`Could not open ${project}/${path}: ${message(cause)}`);
    }
  };

  // -------------------------------------------------------------- history

  const renderHistoryList = (name: string, entries: HistoryEntry[]): HTMLElement => {
    if (entries.length === 0) return el("div", "projects-note", "No versions yet - saving a design commits it here.");
    const list = el("ol", "history-list");
    for (const entry of entries) {
      const item = el("li", "history-entry");
      const row = el("div", "history-row");
      row.append(
        el("span", "history-hash", entry.short),
        el("span", "history-subject", entry.subject),
        el("span", "history-date", formatRelativeDate(entry.date)),
      );

      const body = el("pre", "history-diff");
      body.hidden = true;
      let loaded = false;
      const diff = el("button", "link-btn", "Diff");
      diff.type = "button";
      diff.setAttribute("aria-expanded", "false");
      diff.addEventListener("click", () => {
        const opening = body.hidden;
        body.hidden = !opening;
        diff.setAttribute("aria-expanded", String(opening));
        if (!opening || loaded) return;
        loaded = true;
        body.textContent = "Loading diff…";
        void apiRequest<CommitDetail>(fetcher, projectUrl(name, `/history/${entry.hash}`)).then(
          (detail) => {
            body.textContent = detail.patch || "No textual changes (binary or empty file).";
          },
          (cause) => {
            body.textContent = message(cause);
            body.classList.add("error");
          },
        );
      });

      const restore = el("button", "link-btn danger", "Restore");
      restore.type = "button";
      restore.setAttribute("aria-label", `Restore version ${entry.short}`);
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
            hooks.toast(`Restored ${entry.short} in ${name}`);
            historyEntries.delete(name);
            await reload();
            const active = hooks.active();
            if (active?.project === name) await openProjectFile(active.project, active.path);
          },
          (cause) => {
            restore.disabled = false;
            restore.textContent = "Restore";
            hooks.toast(`Could not restore: ${message(cause)}`);
          },
        );
      });

      row.append(diff, restore);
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
    target.replaceChildren(el("div", "projects-note", "Loading history…"));
    void apiRequest<{ entries: HistoryEntry[] }>(fetcher, projectUrl(name, "/history")).then(
      (result) => {
        historyEntries.set(name, result.entries);
        target.replaceChildren(renderHistoryList(name, result.entries));
      },
      (cause) => {
        target.replaceChildren(el("div", "projects-note error", `Could not load history: ${message(cause)}`));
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
      hooks.toast(`Could not disconnect: ${message(cause)}`);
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
        status.textContent = "Pick a folder first.";
        status.classList.add("error");
        return;
      }
      connect.disabled = true;
      status.textContent = "Connecting…";
      status.classList.remove("error");
      void apiRequest<ProjectInfo>(fetcher, projectUrl(name, "/codebase"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path }),
      }).then(
        async () => {
          dismiss();
          hooks.toast(`Connected ${path}`);
          await reload();
        },
        (cause) => {
          connect.disabled = false;
          status.textContent = message(cause);
          status.classList.add("error");
        },
      );
    });

    document.body.appendChild(dialog);
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    window.setTimeout(() => dialog.querySelector<HTMLInputElement>(".folder-path")?.focus(), 0);
  };

  // -------------------------------------------------------------- the list

  const render = (): void => {
    container.replaceChildren();
    const active = hooks.active();

    const actions = el("div", "projects-actions");
    const create = el("button", "primary-btn", "New project");
    create.type = "button";
    create.addEventListener("click", () => openWizard("new"));
    const importProject = el("button", "ghost-btn", "Import project");
    importProject.type = "button";
    importProject.addEventListener("click", () => openWizard("git"));
    const refresh = el("button", "ghost-btn", "Refresh");
    refresh.type = "button";
    refresh.addEventListener("click", () => void reload());
    actions.append(create, importProject, refresh);
    container.appendChild(actions);

    if (payload) {
      const root = el("div", "projects-root");
      const count = payload.projects.length;
      root.append("Workspace ", el("code", undefined, payload.root), ` · ${count} ${count === 1 ? "project" : "projects"}`);
      container.appendChild(root);
    }

    if (loading && !payload) {
      container.appendChild(el("div", "projects-note", "Loading projects…"));
      return;
    }
    if (error) {
      const note = el("div", "projects-note error", `Could not load projects: ${error}. Is the editor running through serve.ts?`);
      container.appendChild(note);
      return;
    }
    if (!payload) return;
    if (payload.projects.length === 0) {
      container.appendChild(el("div", "projects-note", "No projects yet - create one from a template, or import a repository or folder."));
      return;
    }

    const list = el("div", "projects-list");
    for (const project of payload.projects) {
      const card = el("section", "project-card");
      const head = el("header", "project-head");
      head.append(el("span", "project-name", project.name));
      head.append(el("span", "project-meta", `${project.files.length} ${project.files.length === 1 ? "design" : "designs"}`));
      card.appendChild(head);
      if (project.files.length === 0) {
        card.appendChild(el("div", "project-empty", "No .slate designs in this project."));
      }
      for (const file of project.files) {
        const row = el("button", "project-file");
        row.type = "button";
        row.classList.toggle("active", active?.project === project.name && active.path === file.path);
        row.append(el("span", "project-file-name", file.path), el("span", "project-file-size", formatSize(file.size)));
        row.title = `${project.path}/${file.path}`;
        row.addEventListener("click", () => void openProjectFile(project.name, file.path));
        card.appendChild(row);
      }

      const codebase = el("div", "project-codebase");
      const connected = project.codebase;
      if (connected) {
        const label = el("span", "codebase-label", "Codebase");
        const path = el("code", "codebase-path", connected.path);
        path.title = connected.path;
        codebase.append(label, path);
        if (!connected.exists) codebase.appendChild(el("span", "codebase-missing", "missing"));
        const change = el("button", "link-btn", "Change");
        change.type = "button";
        change.addEventListener("click", () => openCodebasePicker(project.name, connected.path));
        const remove = el("button", "link-btn danger", "Disconnect");
        remove.type = "button";
        remove.addEventListener("click", () => void disconnectCodebase(project.name));
        codebase.append(change, remove);
      } else {
        const connect = el("button", "ghost-btn small", "Connect codebase");
        connect.type = "button";
        connect.addEventListener("click", () => openCodebasePicker(project.name, ""));
        codebase.appendChild(connect);
      }
      card.appendChild(codebase);

      const versions = el("div", "project-history");
      const historyButton = el("button", "ghost-btn small", "History");
      historyButton.type = "button";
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
      card.appendChild(versions);
      if (historyOpen.has(project.name)) {
        card.classList.add("history-open");
        versions.appendChild(holder);
        historyInto(holder, project.name);
      }

      list.appendChild(card);
    }
    container.appendChild(list);
  };

  const reload = async (): Promise<void> => {
    if (pending) return pending;
    loading = true;
    error = null;
    render();
    pending = (async () => {
      try {
        payload = await apiRequest<ProjectsPayload>(fetcher, "api/projects");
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
      { id: "git", label: "From git" },
      { id: "folder", label: "Local folder" },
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
      status.textContent = text;
      status.classList.toggle("error", isError);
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

    const renderWizard = (): void => {
      for (const button of modes.querySelectorAll<HTMLButtonElement>("button")) {
        button.classList.toggle("active", button.dataset.mode === mode);
        button.disabled = busy;
      }
      body.replaceChildren();
      go.textContent = mode === "new" ? "Create project" : mode === "git" ? "Clone project" : "Import folder";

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
        if (!browser) {
          browser = createFolderBrowser(fetcher, "", (path) => {
            const input = dialog.querySelector<HTMLInputElement>("#wizard-folder-name");
            if (input) input.value = path.split("/").pop() ?? "";
          });
        }
        body.appendChild(browser.element);
        const name = nameInput(browser.path()?.split("/").pop() ?? "");
        name.id = "wizard-folder-name";
        body.appendChild(field("Project name", name));
        appendImportTemplate();
        window.setTimeout(() => browser?.element.querySelector<HTMLButtonElement>(".folder-row")?.focus(), 0);
      }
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
            setStatus("Copying…");
            project = await apiRequest<ProjectInfo>(fetcher, "api/projects/import", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ kind: "folder", path, name: name || undefined, template: importTemplate || undefined }),
            });
          }
          hooks.toast(`Created ${project.name}`);
          closeWizard?.();
          await reload();
          const first = project.files[0];
          if (first) await openProjectFile(project.name, first.path);
          else hooks.toast(`"${project.name}" has no .slate designs yet`);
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
  };
}
