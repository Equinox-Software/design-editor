// What the parts of the projects panel share.

import type { CodeDesign, CodeOptions, HistoryEntry, ProjectInfo } from "../../api/projects.ts";
import type { Framework } from "../../core/components/components.ts";
import type { Look } from "../../core/components/looks.ts";
import type { Toast } from "../../ui/alert.ts";
import type { Place } from "./file-session.ts";

/** How the screens in the code of an app are read and drawn. */
export interface CodeHooks {
  options: () => CodeOptions;
  /** The viewport of the preview, which app pages are drawn for. */
  device: () => string;
  change: (options: { lang?: string; device?: string }) => void;
}

export interface ProjectHooks {
  /** A project file was opened: the editor should show it. */
  openFile: (project: string, path: string, text: string, version: string | null) => void;
  /** The file currently open, highlighted in the list. */
  active: () => { project: string; path: string } | null;
  toast: Toast;
  /** The open design while it belongs to no project. */
  looseDesign?: () => { name: string; text: string } | null;
  /** A project or a design has another name now, or is gone. */
  moved?: (from: Place, to: Place | null) => void;
  /** Screens were drawn from code: a new design for `path`, or more screens for the open one. */
  openCode?: (project: string, path: string, result: CodeDesign, mode: "open" | "add") => void;
  code?: CodeHooks;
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

export interface ProjectsContext {
  request: typeof fetch;
  hooks: ProjectHooks;
  /** Fetches the projects again and draws the panel. */
  reload(): Promise<void>;
  openFile(project: string, path: string): Promise<void>;
  /** Whether a project of that name is there already. */
  isTaken(name: string): boolean;
}
