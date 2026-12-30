// What the server offers for projects: their designs, versions, settings and
// the code they belong to. `request` is injectable so tests can fake the server.

import type { Framework } from "../core/components/components.ts";
import type { Look } from "../core/components/looks.ts";
import { apiRequest, readResponse, sendJson } from "./http.ts";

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

export interface ProjectTemplate {
  id: string;
  label: string;
  description?: string;
  /** Use case grouping in the gallery, when the server provides one. */
  category?: string;
}

export interface ProjectsPayload {
  root: string;
  templates: ProjectTemplate[];
  projects: ProjectInfo[];
}

export interface FolderListing {
  path: string;
  parent: string | null;
  dirs: Array<{ name: string; path: string }>;
  /** How many designs are right in this folder. */
  designs: number;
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

export interface NewDesign {
  /** Where it should go in the project; the server adds a number when that place is taken. */
  path: string;
  text: string;
}

/** What a new project is made of. */
export type ProjectSource =
  | { kind: "files"; name: string; designs: NewDesign[] }
  | { kind: "git"; url: string; name?: string; template?: string }
  | { kind: "folder"; path: string; name?: string; template?: string }
  | { kind: "codebase"; path: string; name?: string; liveUrl?: string };

export const projectUrl = (project: string, suffix = ""): string => `api/projects/${encodeURIComponent(project)}${suffix}`;
const fileUrl = (project: string, path: string): string => projectUrl(project, `/file?path=${encodeURIComponent(path)}`);

export const listProjects = (request: typeof fetch = fetch): Promise<ProjectsPayload> => apiRequest(request, "api/projects");

export const listFolders = (path: string, request: typeof fetch = fetch): Promise<FolderListing> =>
  apiRequest(request, `api/fs/browse?path=${encodeURIComponent(path)}`);

export const createProject = (name: string, template: string, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, "api/projects", sendJson("POST", { name, template }));

export const importProject = (source: ProjectSource, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, "api/projects/import", sendJson("POST", source));

/**
 * Writes one design back to its project; the server commits it as a version.
 * `base` is the version it was read as, null when the file must not exist yet,
 * and undefined to overwrite whatever is there.
 */
export function saveProjectFile(
  project: string,
  path: string,
  text: string,
  base?: string | null,
  note = "",
  request: typeof fetch = fetch,
): Promise<SaveResult> {
  const url = `${fileUrl(project, path)}${note ? `&note=${encodeURIComponent(note)}` : ""}`;
  return apiRequest(request, url, { method: "PUT", body: text, ...(base === undefined ? {} : { headers: { "x-slate-base": base ?? "none" } }) });
}

export async function readProjectFile(project: string, path: string, request: typeof fetch = fetch): Promise<{ text: string; version: string | null }> {
  const response = await request(fileUrl(project, path));
  return { version: response.headers.get("x-slate-version"), text: await readResponse<string>(response) };
}

export const addDesigns = async (project: string, designs: NewDesign[], request: typeof fetch = fetch): Promise<string[]> =>
  (await apiRequest<{ paths: string[] }>(request, projectUrl(project, "/files"), sendJson("POST", { designs }))).paths;

export const addBlankDesign = async (project: string, name: string, request: typeof fetch = fetch): Promise<string> =>
  (await apiRequest<{ paths: string[] }>(request, projectUrl(project, "/files"), sendJson("POST", { name }))).paths[0];

const designUrl = (project: string, action: string, path: string): string => projectUrl(project, `/file${action}?path=${encodeURIComponent(path)}`);

/** Renames or moves a design; resolves to its new path. */
export const renameDesign = async (project: string, path: string, to: string, request: typeof fetch = fetch): Promise<string> =>
  (await apiRequest<{ path: string }>(request, designUrl(project, "/name", path), sendJson("PUT", { path: to }))).path;

export const copyDesign = async (project: string, path: string, request: typeof fetch = fetch): Promise<string> =>
  (await apiRequest<{ path: string }>(request, designUrl(project, "/copy", path), { method: "POST" })).path;

export const removeDesign = (project: string, path: string, request: typeof fetch = fetch): Promise<unknown> =>
  apiRequest(request, designUrl(project, "", path), { method: "DELETE" });

export const renameProject = (project: string, name: string, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, projectUrl(project, "/name"), sendJson("PUT", { name }));

/** Moves a project to the trash of the workspace; resolves to its folder there. */
export const removeProject = async (project: string, request: typeof fetch = fetch): Promise<string> =>
  (await apiRequest<{ trash: string }>(request, projectUrl(project), { method: "DELETE" })).trash;

export const setProjectFramework = (project: string, framework: Framework, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, projectUrl(project, "/framework"), sendJson("PUT", { framework }));

export const setProjectLook = (project: string, look: Look | null, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, projectUrl(project, "/look"), sendJson("PUT", { look }));

/** Remembers where the running web app is; an empty address forgets it. */
export const setProjectLiveUrl = (project: string, url: string, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, projectUrl(project, "/live"), sendJson("PUT", { url }));

export const setProjectTracking = (project: string, sources: string[], request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, projectUrl(project, "/tracking"), sendJson("PUT", { sources }));

export const connectCodebase = (project: string, path: string, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, projectUrl(project, "/codebase"), sendJson("POST", { path }));

export const disconnectCodebase = (project: string, request: typeof fetch = fetch): Promise<ProjectInfo> =>
  apiRequest(request, projectUrl(project, "/codebase"), { method: "DELETE" });

/** The screens found in the connected codebase; `isFresh` reads the code again. */
export const listCodeScreens = (project: string, lang: string, isFresh = false, request: typeof fetch = fetch): Promise<CodeScreens> =>
  apiRequest(request, projectUrl(project, `/screens?lang=${lang}${isFresh ? "&fresh=1" : ""}`));

/** Draws screens of the connected codebase again. */
export const drawCodeScreens = (
  project: string,
  ids: string[],
  { lang, width, height }: CodeOptions,
  name: string,
  request: typeof fetch = fetch,
): Promise<CodeDesign> => apiRequest(request, projectUrl(project, "/screens"), sendJson("POST", { ids, lang, width, height, name }));

/** The versions of a project, or only those that changed one file. */
export async function listVersions(project: string, path?: string, request: typeof fetch = fetch): Promise<HistoryEntry[]> {
  const query = path === undefined ? "" : `?path=${encodeURIComponent(path)}`;
  return (await apiRequest<{ entries: HistoryEntry[] }>(request, projectUrl(project, `/history${query}`))).entries;
}

export const readVersion = (project: string, hash: string, request: typeof fetch = fetch): Promise<CommitDetail> =>
  apiRequest(request, projectUrl(project, `/history/${hash}`));

export const readFileAt = (project: string, hash: string, path: string, request: typeof fetch = fetch): Promise<string> =>
  apiRequest(request, projectUrl(project, `/history/${hash}/file?path=${encodeURIComponent(path)}`));

/** Brings all files of an older version back, as a new version. */
export const restoreVersion = (project: string, hash: string, request: typeof fetch = fetch): Promise<unknown> =>
  apiRequest(request, projectUrl(project, `/history/${hash}/restore`), { method: "POST" });
