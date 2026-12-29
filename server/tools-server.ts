// Tells which programs Slate needs are missing on this machine, and installs
// them when the person at it agreed.
//
//   GET  /api/tools                 → { tools: ToolInfo[] }
//   POST /api/tools { tool: "git" } → starts the installation; GET tells how it goes

import { errorMessage } from "../src/shared/text.ts";
import { isToolId, type ToolId, type ToolInfo } from "../src/shared/tools.ts";
import { byHand, findTool, installTool, recipeFor } from "../workspace/tools.ts";
import { jsonBody } from "./http.ts";
import { isLocalRequest } from "./local-requests.ts";

export interface ToolBox {
  find(id: ToolId): string | null;
  offer(id: ToolId): string | null;
  install(id: ToolId): Promise<void>;
}

const machineTools: ToolBox = { find: (id) => findTool(id), offer: (id) => recipeFor(id)?.offer ?? null, install: (id) => installTool(id) };

export function createToolsHandler(box: ToolBox = machineTools): (request: Request, from: { address: string | null }) => Promise<Response | null> {
  const running = new Set<ToolId>();
  const errors = new Map<ToolId, string>();

  const infoOf = (id: ToolId): ToolInfo => ({
    id,
    state: running.has(id) ? "installing" : box.find(id) ? "ready" : "missing",
    offer: box.offer(id),
    byHand: byHand(id),
    error: errors.get(id),
  });
  const status = (code = 200): Response =>
    Response.json({ tools: [infoOf("git"), infoOf("latex")] }, { status: code, headers: { "cache-control": "no-store" } });

  const start = async (id: ToolId): Promise<void> => {
    running.add(id);
    errors.delete(id);
    try {
      await box.install(id);
    } catch (error) {
      errors.set(id, errorMessage(error));
    } finally {
      running.delete(id);
    }
  };

  return async (request, { address }) => {
    if (new URL(request.url).pathname !== "/api/tools") return null;
    if (!isLocalRequest(request, address))
      return Response.json({ error: "Programs can only be installed from the machine the editor runs on" }, { status: 403 });
    if (request.method === "GET") return status();
    if (request.method !== "POST") return new Response("Not found", { status: 404 });
    const { tool } = await jsonBody(request);
    if (!isToolId(tool)) return Response.json({ error: "unknown tool" }, { status: 400 });
    if (!running.has(tool) && !box.find(tool)) void start(tool);
    return status(202);
  };
}

export const handleToolsRequest = createToolsHandler();
