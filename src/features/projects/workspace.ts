// The projects of the workspace: loading them, opening their files and choosing their look.

import { listProjects, type ProjectInfo, type ProjectsPayload, readProjectFile, setProjectLook } from "../../api/projects.ts";
import type { Look } from "../../core/components/looks.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { whileBusy } from "../../ui/busy.ts";
import type { ProjectHooks, ProjectsContext } from "./context.ts";

/** A page that was opened as a file has no server to ask. */
export const isFileProtocol = (): boolean => typeof location !== "undefined" && location.protocol === "file:";

interface WorkspaceState {
  payload: ProjectsPayload | null;
  error: string | null;
  isLoading: boolean;
}

export interface Workspace {
  readonly state: Readonly<WorkspaceState>;
  /** What the parts of the tab get to work with. */
  context: ProjectsContext;
  /** The project of that name, once the list is loaded. */
  find(name: string): Promise<ProjectInfo | undefined>;
  setLook(name: string, look: Look | null): Promise<void>;
}

/** `changed` is called whenever the state is another one, `reloading` before the list is fetched. */
export function createWorkspace(hooks: ProjectHooks, request: typeof fetch, changed: () => void, reloading: () => void): Workspace {
  const state: WorkspaceState = { payload: null, error: null, isLoading: false };
  let pending: Promise<void> | null = null;

  const fetchProjects = async (): Promise<void> => {
    try {
      state.payload = await whileBusy(listProjects(request));
      hooks.onProjects?.(state.payload.projects);
    } catch (cause) {
      state.error = errorMessage(cause);
    } finally {
      state.isLoading = false;
      pending = null;
      changed();
    }
  };

  const reload = async (): Promise<void> => {
    if (pending) return pending;
    if (isFileProtocol()) return changed();
    reloading();
    Object.assign(state, { isLoading: true, error: null });
    changed();
    pending = fetchProjects();
    return pending;
  };

  const openFile = async (project: string, path: string): Promise<void> => {
    try {
      const { text, version } = await whileBusy(readProjectFile(project, path, request));
      hooks.openFile(project, path, text, version);
    } catch (cause) {
      hooks.toast(m.projects_open_failed({ file: `${project}/${path}`, error: errorMessage(cause) }), "error");
    }
  };

  const isTaken = (name: string): boolean => {
    const folder = name.trim().replace(/\s+/g, "-").toLowerCase();
    return state.payload?.projects.some((project) => project.name.toLowerCase() === folder) ?? false;
  };

  return {
    state,
    context: { request, hooks, reload, openFile, isTaken },
    async find(name) {
      if (!state.payload) await reload();
      return state.payload?.projects.find((project) => project.name === name);
    },
    async setLook(name, look) {
      try {
        const updated = await whileBusy(setProjectLook(name, look, request));
        if (state.payload) state.payload.projects = state.payload.projects.map((project) => (project.name === name ? updated : project));
        changed();
        hooks.lookChanged?.(name, updated.look ?? null);
      } catch (cause) {
        hooks.toast(errorMessage(cause), "error");
      }
    },
  };
}
