// The programs on the machine of the server, and installing missing ones.

import type { ToolId, ToolInfo } from "../shared/tools.ts";
import { apiRequest, sendJson } from "./http.ts";

/** Null when there is no server on this machine to ask. */
export async function listTools(request: typeof fetch = fetch): Promise<ToolInfo[] | null> {
  try {
    return (await apiRequest<{ tools?: ToolInfo[] }>(request, "api/tools")).tools ?? null;
  } catch {
    return null;
  }
}

const POLL_MS = 1000;

/** Installs a program; resolves to why that failed, or null when it is there. */
export async function installTool(id: ToolId, request: typeof fetch = fetch, pollMs = POLL_MS): Promise<string | null> {
  let { tools } = await apiRequest<{ tools: ToolInfo[] }>(request, "api/tools", sendJson("POST", { tool: id }));
  for (;;) {
    const tool = tools.find((entry) => entry.id === id);
    if (tool?.state !== "installing") return tool?.state === "ready" ? null : (tool?.error ?? "it is still missing");
    await new Promise((resolve) => setTimeout(resolve, pollMs));
    ({ tools } = await apiRequest<{ tools: ToolInfo[] }>(request, "api/tools"));
  }
}
