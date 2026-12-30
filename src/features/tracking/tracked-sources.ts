// What Jira and Confluence know about the open project: the connection, the sources it follows and what was read from them.

import { type Connection, disconnectAtlassian, readConnection, readTracked } from "../../api/atlassian.ts";
import { ApiError } from "../../api/http.ts";
import { listProjects, setProjectTracking } from "../../api/projects.ts";
import type { Editor } from "../../core/editing/state.ts";
import { coverageOf, isReference, type Reference } from "../../core/flow/tracking.ts";
import { errorMessage } from "../../shared/text.ts";
import type { Toast } from "../../ui/alert.ts";

interface SourcesState {
  connection: Connection | null;
  /** The editor's server is not there, or on another machine. */
  problem: string;
  /** Atlassian no longer takes the sign-in. */
  isSignedOut: boolean;
  isLoading: boolean;
  sources: string[];
  failed: Array<{ source: string; reason: string }>;
  /** Sources that have more than was read. */
  cut: string[];
  readAt: number;
}

export interface TrackedSources {
  readonly state: Readonly<SourcesState>;
  project(): string | null;
  titleOf(source: string): string;
  /** Whether the state belongs to the open project. */
  isCurrent(): boolean;
  load(isFresh?: boolean): Promise<void>;
  setSources(sources: string[]): Promise<void>;
  /** Goes on with a connection that was just made. */
  connected(connection: Connection): void;
  disconnect(): Promise<void>;
  /** Finds out whether Jira and Confluence are connected, without reading anything there. */
  learnConnection(): Promise<void>;
  /** Loads titles and statuses when the opened design has references. */
  projectOpened(): void;
}

export interface SourcesHost {
  toast: Toast;
  /** The connection to Jira and Confluence is known now, or changed. */
  connectionChanged(connection: Connection): void;
}

const NOTHING_READ = { failed: [], cut: [], readAt: 0 };

export function createTrackedSources(editor: Editor, host: SourcesHost, changed: () => void): TrackedSources {
  const state: SourcesState = { connection: null, problem: "", isSignedOut: false, isLoading: false, sources: [], ...NOTHING_READ };
  let loadedFor: string | null = null;

  const project = (): string | null => editor.file?.project ?? null;
  const isCurrent = (): boolean => loadedFor === project();
  const outerRefs = (): Reference[] => [...coverageOf(editor.doc).keys()].filter(isReference);

  const setConnection = (connection: Connection): void => {
    state.connection = connection;
    host.connectionChanged(connection);
  };

  const readSources = async (name: string): Promise<void> => {
    const { projects } = await listProjects();
    state.sources = projects.find((entry) => entry.name === name)?.tracking ?? [];
  };

  /** False when another project was opened meanwhile. */
  const readItems = async (name: string | null, isFresh: boolean): Promise<boolean> => {
    const refs = outerRefs();
    if (!state.connection?.connected || !name || (state.sources.length === 0 && refs.length === 0)) {
      Object.assign(state, NOTHING_READ);
      editor.setTracked([]);
      return true;
    }
    const { items, failed, cut, readAt } = await readTracked(name, refs, isFresh);
    if (project() !== name) return false;
    Object.assign(state, { failed, cut, readAt });
    editor.setTracked(items);
    return true;
  };

  const load = async (isFresh = false): Promise<void> => {
    const name = project();
    state.isLoading = true;
    changed();
    try {
      setConnection(await readConnection());
      state.problem = "";
      if (name) await readSources(name);
      if (!(await readItems(name, isFresh))) return;
      state.isSignedOut = false;
      loadedFor = name;
    } catch (cause) {
      state.isSignedOut = cause instanceof ApiError && cause.trouble === "signIn";
      state.problem = errorMessage(cause);
      loadedFor = name;
    } finally {
      state.isLoading = false;
      changed();
    }
  };

  const reporting = async (run: () => Promise<void>): Promise<void> => {
    try {
      await run();
    } catch (cause) {
      host.toast(errorMessage(cause), "error");
    }
  };

  return {
    state,
    project,
    titleOf: (source) => editor.tracked.find((item) => item.ref === source)?.title || source,
    isCurrent,
    load,
    async setSources(sources) {
      const name = project();
      if (!name) return;
      await reporting(async () => {
        state.sources = (await setProjectTracking(name, sources)).tracking ?? [];
        await load();
      });
    },
    connected(connection) {
      setConnection(connection);
      void load();
    },
    disconnect: () =>
      reporting(async () => {
        await disconnectAtlassian();
        await load();
      }),
    async learnConnection() {
      state.connection ??= await readConnection().catch(() => null);
      if (state.connection) host.connectionChanged(state.connection);
    },
    projectOpened() {
      if (isCurrent() && state.connection) return;
      state.sources = [];
      loadedFor = null;
      if (editor.tracked.length > 0) editor.setTracked([]);
      if (outerRefs().length > 0) void load();
    },
  };
}
