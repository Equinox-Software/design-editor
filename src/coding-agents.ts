// The editor's side of agent-server.ts: threads in T3 Code that work on the
// open design, and telling the MCP server what is open and selected.

import type { Editor } from "./state.ts";
import { indexPaths } from "./agent-tags.ts";
import { apiRequest } from "./projects.ts";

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

const JSON_HEADERS = { "content-type": "application/json" };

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
  apiRequest<ThreadInfo>(fetch, "api/agent/threads", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ ...instruction, place }) });

export const continueThread = (id: string, instruction: Instruction): Promise<unknown> =>
  apiRequest(fetch, `api/agent/threads/${encodeURIComponent(id)}`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(instruction) });

const POLL_DELAY = 4000;
const MAX_FAILURES = 5;

/** Follows a thread until nobody works in it any more. */
export async function followThread(id: string, step: (progress: ThreadProgress) => void, delay = POLL_DELAY): Promise<void> {
  for (let failures = 0; failures < MAX_FAILURES; ) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (document.hidden) continue;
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

const CONTEXT_DELAY = 500;

/** Keeps the MCP server informed about the open file, the selection and the tags. */
export function shareContext(editor: Editor, isDirty: () => boolean): void {
  let sent = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = async (): Promise<void> => {
    if (!(await agentInfo())) return;
    const file = editor.file && { project: editor.file.project, path: editor.file.path };
    const context = JSON.stringify({ file, isDirty: isDirty(), selection: indexPaths(editor.doc, editor.selection), tags: indexPaths(editor.doc, editor.tags) });
    if (context === sent) return;
    sent = context;
    await fetch("api/agent/context", { method: "PUT", headers: JSON_HEADERS, body: context }).catch(() => {});
  };
  const plan = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void send(), CONTEXT_DELAY);
  };
  editor.onChange(plan);
  // Another window may have reported its own design in the meantime.
  window.addEventListener("focus", () => {
    sent = "";
    plan();
  });
  plan();
}
