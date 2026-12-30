// Tells which programs Slate needs are missing on this machine, and installs
// them when the person at it agreed.

import { isToolId } from "../src/shared/tools.ts";
import { Installer, machineTools, type ToolBox } from "../workspace/tools/tool-box.ts";
import { createRouter, onlyLocal } from "./router.ts";

export function createToolsHandler(box: ToolBox = machineTools): (request: Request, from: { address: string | null }) => Promise<Response | null> {
  const installer = new Installer(box);
  const status = (code: number): Response => Response.json({ tools: installer.list() }, { status: code, headers: { "cache-control": "no-store" } });

  return createRouter<{ address: string | null }>(
    {
      "GET /api/tools": () => status(200),
      // { tool: "git" } starts the installation; GET tells how it goes.
      "POST /api/tools": async ({ body }) => {
        const { tool } = await body();
        if (!isToolId(tool)) throw new Error("unknown tool");
        installer.start(tool);
        return status(202);
      },
    },
    { refuse: onlyLocal("Programs can only be installed") },
  );
}

export const handleToolsRequest = createToolsHandler();
