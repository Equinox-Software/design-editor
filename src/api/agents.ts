// What the server offers for coding agents: threads in T3 Code that work on the open design.

import { apiRequest, sendJson } from "./http.ts";

export interface AgentInfo {
  /** T3 Code is installed on the machine the editor runs on. */
  t3: boolean;
  mcp: { command: string; args: string[]; url: string };
}

export interface ThreadInfo {
  id: string;
  title: string;
  link: string | null;
  isWorking: boolean;
  isWaiting: boolean;
}

export interface ThreadProgress extends ThreadInfo {
  reply: string | null;
  error: string | null;
}

export interface AgentPlace {
  place: "code" | "design";
  label: string;
  threads: ThreadInfo[];
}

/** What this machine offers; null when the page is hosted elsewhere. */
let info: Promise<AgentInfo | null> | null = null;
export const agentInfo = (): Promise<AgentInfo | null> => (info ??= apiRequest<AgentInfo>(fetch, "api/agent").catch(() => null));

export const agentPlaces = async (project: string, withThreads: boolean): Promise<AgentPlace[]> =>
  (await apiRequest<{ places: AgentPlace[] }>(fetch, `api/agent/${withThreads ? "threads" : "places"}?project=${encodeURIComponent(project)}`)).places;

export interface Instruction {
  project: string;
  path: string;
  title: string;
  message: string;
}

export const startThread = (place: string, instruction: Instruction): Promise<ThreadInfo> =>
  apiRequest<ThreadInfo>(fetch, "api/agent/threads", sendJson("POST", { ...instruction, place }));

export const continueThread = (id: string, instruction: Instruction): Promise<unknown> =>
  apiRequest(fetch, `api/agent/threads/${encodeURIComponent(id)}`, sendJson("POST", instruction));

/** What is open and selected in the editor. Layers are named by where they are in the tree. */
export interface EditorContext {
  file: { project: string; path: string } | null;
  isDirty: boolean;
  selection: string[];
  tags: string[];
}

/** Tells the MCP server what somebody works on; without a server nobody needs to know. */
export async function shareEditorContext(context: EditorContext): Promise<void> {
  await fetch("api/agent/context", sendJson("PUT", context)).catch(() => {});
}

export interface ClaudeInfo {
  isFound: boolean;
  slate: "ready" | "other" | "missing";
  atlassian: boolean;
}

export const claudeInfo = (): Promise<ClaudeInfo> => apiRequest(fetch, "api/agent/claude");
export const connectClaude = (server: "slate" | "atlassian"): Promise<ClaudeInfo> =>
  apiRequest(fetch, "api/agent/claude", sendJson("POST", { action: "connect", server }));
export const tryMcpServer = (): Promise<{ tools: number; ms: number }> => apiRequest(fetch, "api/agent/claude", sendJson("POST", { action: "try" }));

const POLL_DELAY = 4000;
const MAX_FAILURES = 5;

/** Follows a thread until nobody works in it any more. */
export async function followThread(id: string, step: (progress: ThreadProgress) => void, delay = POLL_DELAY): Promise<void> {
  for (let failures = 0; failures < MAX_FAILURES;) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      const progress = await apiRequest<ThreadProgress>(fetch, `api/agent/threads/${encodeURIComponent(id)}`);
      failures = 0;
      step(progress);
      if (!progress.isWorking) return;
    } catch {
      failures += 1;
    }
  }
  throw new Error("Lost the connection to the thread");
}
