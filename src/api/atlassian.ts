// Jira and Confluence, read through the server the editor was loaded from.

import type { TrackedItem } from "../core/flow/tracking.ts";
import { apiRequest, sendJson } from "./http.ts";

export interface Connection {
  connected: boolean;
  site?: string;
  email?: string;
  /** What the person is called there. */
  name?: string;
  jira?: boolean;
  confluence?: boolean;
}

export interface FoundSource {
  source: string;
  kind: "project" | "epic" | "story" | "page";
  title: string;
  detail: string;
}

export interface TrackedAnswer {
  items: TrackedItem[];
  failed: Array<{ source: string; reason: string }>;
  cut: string[];
  readAt: number;
}

const PATH = "api/atlassian";

export const readConnection = (): Promise<Connection> => apiRequest(fetch, PATH);
export const connectAtlassian = (signIn: { site: string; email: string; token: string }): Promise<Connection> =>
  apiRequest(fetch, PATH, sendJson("PUT", signIn));
export const disconnectAtlassian = (): Promise<Connection> => apiRequest(fetch, PATH, { method: "DELETE" });

export const checkSite = async (site: string): Promise<string> =>
  (await apiRequest<{ site: string }>(fetch, `${PATH}/site?site=${encodeURIComponent(site)}`)).site;

export const searchSources = async (query: string, signal: AbortSignal): Promise<FoundSource[]> =>
  (await apiRequest<{ results: FoundSource[] }>(fetch, `${PATH}/search?q=${encodeURIComponent(query)}`, { signal })).results;

export const readTracked = (project: string, refs: readonly string[], isFresh: boolean): Promise<TrackedAnswer> =>
  apiRequest(fetch, `${PATH}/items?project=${encodeURIComponent(project)}&refs=${encodeURIComponent(refs.join(","))}${isFresh ? "&fresh=1" : ""}`);
