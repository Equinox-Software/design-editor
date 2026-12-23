// The Projects tab and its wizard. A project is a folder of .slate designs in
// the server workspace (see project-server.ts): the tab lists projects, opens
// their files and follows the active one, and the wizard creates a project
// from a template or imports one from git or a local folder.

export interface ProjectFile {
  path: string;
  name: string;
  size: number;
  modified: number;
}

export interface ProjectInfo {
  name: string;
  path: string;
  files: ProjectFile[];
}

export interface ProjectTemplate {
  id: string;
  label: string;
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

/** Writes one design back to its project file. */
export async function saveProjectFile(project: string, path: string, text: string, request: typeof fetch = fetch): Promise<void> {
  await apiRequest(request, fileUrl(project, path), { method: "PUT", body: text });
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

export function createProjectsView(container: HTMLElement, hooks: ProjectHooks, options: ProjectsOptions = {}): ProjectsView {
  const fetcher = options.request ?? fetch;
  let payload: ProjectsPayload | null = null;
  let error: string | null = null;
  let loading = false;
  let pending: Promise<void> | null = null;

  const openProjectFile = async (project: string, path: string): Promise<void> => {
    try {
      const text = await apiRequest<string>(fetcher, fileUrl(project, path));
      hooks.openFile(project, path, text);
    } catch (cause) {
      hooks.toast(`Could not open ${project}/${path}: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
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
      root.append("Workspace ", el("code", undefined, payload.root));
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
        error = cause instanceof Error ? cause.message : String(cause);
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
    let folder: BrowseResult | null = null;
    let folderError: string | null = null;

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
        void renderWizard();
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

    const setStatus = (message: string, isError = false): void => {
      status.textContent = message;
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

    const browse = async (path: string): Promise<void> => {
      folderError = null;
      try {
        folder = await apiRequest<BrowseResult>(fetcher, `api/fs/browse?path=${encodeURIComponent(path)}`);
      } catch (cause) {
        folderError = cause instanceof Error ? cause.message : String(cause);
      }
      await renderWizard();
    };

    const renderWizard = async (): Promise<void> => {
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
        const select = el("select", "wizard-input") as HTMLSelectElement;
        select.id = "wizard-template";
        for (const template of payload?.templates ?? [{ id: "blank", label: "Blank design" }]) {
          const option = el("option", undefined, template.label) as HTMLOptionElement;
          option.value = template.id;
          select.appendChild(option);
        }
        body.appendChild(field("Starter template", select));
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
        window.setTimeout(() => url.focus(), 0);
      } else {
        if (!folder && !folderError) {
          body.appendChild(el("div", "projects-note", "Loading folders…"));
          void browse("");
          return;
        }
        const bar = el("div", "folder-bar");
        const up = el("button", "ghost-btn", "↑ Up");
        up.type = "button";
        up.disabled = !folder?.parent;
        up.addEventListener("click", () => folder?.parent && void browse(folder.parent));
        const path = el("input", "folder-path") as HTMLInputElement;
        path.value = folder?.path ?? "";
        path.spellcheck = false;
        path.setAttribute("aria-label", "Folder path");
        path.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void browse(path.value);
          }
        });
        bar.append(up, path);
        body.appendChild(bar);

        if (folderError) {
          body.appendChild(el("div", "projects-note error", folderError));
        } else if (folder) {
          const dirs = el("div", "folder-list");
          if (folder.dirs.length === 0) dirs.appendChild(el("div", "projects-note", "No subfolders - import this folder."));
          for (const dir of folder.dirs) {
            const row = el("button", "folder-row", dir.name);
            row.type = "button";
            row.addEventListener("click", () => void browse(dir.path));
            dirs.appendChild(row);
          }
          body.appendChild(dirs);
          const name = nameInput(folder.path.split("/").pop() ?? "");
          name.id = "wizard-folder-name";
          body.appendChild(field("Project name", name));
        }
        window.setTimeout(() => body.querySelector<HTMLButtonElement>(".folder-row")?.focus(), 0);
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
              body: JSON.stringify({ name, template: dialog.querySelector<HTMLSelectElement>("#wizard-template")?.value ?? "blank" }),
            });
          } else if (mode === "git") {
            const url = dialog.querySelector<HTMLInputElement>("#wizard-git-url")?.value.trim() ?? "";
            if (!url) throw new Error("Paste a repository URL first.");
            setStatus("Cloning…");
            project = await apiRequest<ProjectInfo>(fetcher, "api/projects/import", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ kind: "git", url, name: name || undefined }),
            });
          } else {
            if (!folder) throw new Error("Pick a folder first.");
            setStatus("Copying…");
            project = await apiRequest<ProjectInfo>(fetcher, "api/projects/import", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ kind: "folder", path: folder.path, name: name || undefined }),
            });
          }
          hooks.toast(`Created ${project.name}`);
          closeWizard?.();
          await reload();
          const first = project.files[0];
          if (first) await openProjectFile(project.name, first.path);
          else hooks.toast(`"${project.name}" has no .slate designs yet`);
        } catch (cause) {
          setStatus(cause instanceof Error ? cause.message : String(cause), true);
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
    void renderWizard();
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
