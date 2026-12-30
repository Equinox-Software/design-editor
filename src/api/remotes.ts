// Where the versions of a project are pushed to.

import { apiRequest, sendJson } from "./http.ts";
import { projectUrl } from "./projects.ts";

export interface RemoteInfo {
  url: string | null;
  suggested: string | null;
  branch: string;
  autoPush: boolean;
  ahead: number;
  behind: number;
}

export interface RemoteSettings {
  url: string;
  branch: string;
  autoPush: boolean;
}

export interface RemoteExchange extends RemoteInfo {
  pushed: number;
  pulled: number;
}

const remoteUrl = (project: string, action = ""): string => projectUrl(project, `/remote${action}`);

export const readRemote = (project: string, request: typeof fetch = fetch): Promise<RemoteInfo> => apiRequest(request, remoteUrl(project));

export const setRemote = (project: string, settings: RemoteSettings, request: typeof fetch = fetch): Promise<RemoteInfo> =>
  apiRequest(request, remoteUrl(project), sendJson("PUT", settings));

export const forgetRemote = (project: string, request: typeof fetch = fetch): Promise<RemoteInfo> =>
  apiRequest(request, remoteUrl(project), { method: "DELETE" });

export const exchangeVersions = (project: string, action: "push" | "pull", request: typeof fetch = fetch): Promise<RemoteExchange> =>
  apiRequest(request, remoteUrl(project, `/${action}`), { method: "POST" });
