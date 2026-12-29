// The Projects tab. A project is a workspace folder of .slate designs on the
// server: the tab lists projects, opens their files and follows the active one.

import { listProjects, type ProjectInfo, type ProjectsPayload, readProjectFile, setProjectLook } from "../../api/projects.ts";
import type { Look } from "../../core/looks.ts";
import { errorMessage } from "../../shared/text.ts";
import { alertBox } from "../../ui/alert.ts";
import { whileBusy } from "../../ui/busy.ts";
import { brandMarkSrc } from "../../ui/brand.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton, showGlyph } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { createCodeScreenList } from "./code-screens.ts";
import type { ProjectHooks, ProjectsContext } from "./context.ts";
import { type CardParts, designCount, drawProjectCard, frameworkSelect } from "./project-card.ts";
import { icon } from "./project-icons.ts";
import { createVersionList } from "./version-list.ts";
import { createWizard, type WizardMode } from "./wizard.ts";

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
  /** Chooses the framework of a project; empty until the projects are loaded. */
  frameworkSelect(project: string): HTMLElement;
}

export interface ProjectsOptions {
  /** Fetch implementation; injectable so tests can fake the server. */
  request?: typeof fetch;
}

const isFileProtocol = (): boolean => typeof location !== "undefined" && location.protocol === "file:";

export function createProjectsView(container: HTMLElement, hooks: ProjectHooks, options: ProjectsOptions = {}): ProjectsView {
  const request = options.request ?? fetch;
  let payload: ProjectsPayload | null = null;
  let error: string | null = null;
  let isLoading = false;
  let pending: Promise<void> | null = null;

  const openFile = async (project: string, path: string): Promise<void> => {
    try {
      const { text, version } = await whileBusy(readProjectFile(project, path, request));
      hooks.openFile(project, path, text, version);
    } catch (cause) {
      hooks.toast(`Could not open ${project}/${path}: ${errorMessage(cause)}`, "error");
    }
  };

  const setLook = async (name: string, look: Look | null): Promise<void> => {
    try {
      const updated = await whileBusy(setProjectLook(name, look, request));
      if (payload) payload.projects = payload.projects.map((project) => (project.name === name ? updated : project));
      render();
      hooks.lookChanged?.(name, updated.look ?? null);
    } catch (cause) {
      hooks.toast(errorMessage(cause), "error");
    }
  };

  const reload = async (): Promise<void> => {
    if (pending) return pending;
    if (isFileProtocol()) {
      render();
      return;
    }
    parts.versions.forget();
    isLoading = true;
    error = null;
    render();
    pending = (async () => {
      try {
        payload = await whileBusy(listProjects(request));
        hooks.onProjects?.(payload.projects);
      } catch (cause) {
        error = errorMessage(cause);
      } finally {
        isLoading = false;
        pending = null;
        render();
      }
    })();
    return pending;
  };

  const context: ProjectsContext = { request, hooks, reload, openFile };
  const parts: CardParts = {
    versions: createVersionList(context),
    unfolded: new Set(),
    screens: hooks.code ? createCodeScreenList(context, hooks.code) : null,
    setLook,
  };
  const wizard = createWizard(context, {
    templates: () => payload?.templates ?? [],
    connected: (project) => parts.screens?.unfold(project),
  });

  const drawToolbar = (): HTMLElement => {
    const importProject = button("btn btn-outline btn-sm", "", () => wizard.open("git"));
    showGlyph(importProject, "import", "Import project");
    const refresh = button("btn btn-ghost btn-square btn-sm projects-refresh", "", () => void reload());
    refresh.title = "Refresh projects";
    refresh.setAttribute("aria-label", "Refresh projects");
    refresh.replaceChildren(icon("refresh"));
    const create = button("btn btn-primary btn-sm", "", () => wizard.open("new"));
    create.append(glyph("plus"), "New project");
    const actions = el("div", "projects-actions");
    actions.append(create, importProject, refresh);
    const toolbar = el("div", "projects-toolbar");
    toolbar.append(actions);
    return toolbar;
  };

  const drawContent = (): HTMLElement[] => {
    if (isFileProtocol()) return [drawOffline()];
    if (isLoading && !payload) return [skeleton("projects")];
    if (error)
      return [
        alertBox(
          "error",
          `Could not load projects: ${error}. Is the editor running through serve.ts?`,
          glyphButton("btn btn-outline btn-xs", "refresh", "Try again", "Try again", () => void reload()),
        ),
      ];
    if (!payload) return [];
    const { projects } = payload;
    return [drawSummary(payload), projects.length > 0 ? drawList(projects) : drawEmpty()];
  };

  const drawList = (projects: ProjectInfo[]): HTMLElement => {
    const list = el("div", "projects-list");
    list.append(...projects.map((project) => drawProjectCard(context, project, parts)));
    return list;
  };

  const render = (): void => {
    const content = el("div", "projects-content");
    content.append(...drawContent());
    container.replaceChildren(...(isFileProtocol() ? [] : [drawToolbar()]), content);
  };

  const loaded = async (): Promise<ProjectsPayload | null> => {
    if (!payload) await reload();
    return payload;
  };
  const find = async (name: string): Promise<ProjectInfo | undefined> => (await loaded())?.projects.find((project) => project.name === name);

  render();
  return {
    show: () => void reload(),
    reload,
    openWizard: wizard.open,
    lookOf: async (name) => (await find(name))?.look ?? null,
    setLook,
    frameworkSelect(name) {
      const holder = el("span");
      void find(name).then((project) => project && holder.append(frameworkSelect(context, project)));
      return holder;
    },
  };
}

function drawSummary({ root, projects }: ProjectsPayload): HTMLElement {
  const stats = el("div", "projects-stats");
  stats.append(
    el("span", "projects-count", `${projects.length} ${projects.length === 1 ? "project" : "projects"}`),
    el("span", "projects-stat-sep", "·"),
    el("span", "projects-design-count", designCount(projects.reduce((total, project) => total + project.files.length, 0))),
  );
  const top = el("div", "projects-summary-top");
  top.append(el("span", "projects-eyebrow", "Workspace"), stats);
  const path = el("code", "projects-root");
  path.append(el("bdi", "", root));
  path.title = root;
  const row = el("div", "projects-path-row");
  row.append(icon("folder", "projects-icon projects-path-icon"), path);
  const summary = el("section", "projects-summary");
  summary.setAttribute("aria-label", "Workspace");
  summary.append(top, row);
  return summary;
}

function drawEmpty(): HTMLElement {
  const mark = el("img", "brand-mark projects-empty-mark");
  Object.assign(mark, { src: brandMarkSrc(), alt: "", width: 36, height: 36 });
  const empty = el("div", "projects-empty");
  empty.append(
    mark,
    el("strong", "projects-empty-title", "No projects yet"),
    el("p", "projects-empty-copy", "Create one from a template, or connect the code of an app to design with its real screens."),
  );
  return empty;
}

/** Shown when the page was opened as a file, without a server. */
function drawOffline(): HTMLElement {
  const mark = el("span", "projects-offline-mark");
  mark.setAttribute("aria-hidden", "true");
  mark.append(icon("folder", "projects-icon projects-offline-icon"));
  const text = el(
    "p",
    "projects-offline-text",
    "This single-file copy works on its own. Workspace projects, versions and codebases need the Slate server - run ",
  );
  text.append(el("code", "projects-offline-command", "bun run dev"), " and open the editor there.");
  const copy = el("div", "projects-offline-body");
  copy.append(el("strong", "projects-offline-title", "Projects need the local server"), text);
  const box = el("div", "projects-offline");
  box.append(mark, copy);
  return box;
}
