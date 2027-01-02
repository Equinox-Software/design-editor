// Answers the messages of an agent (JSON-RPC, Model Context Protocol).

import { errorMessage } from "../src/shared/text.ts";
import { shortened } from "./answer-size.ts";
import { problemWith } from "./args.ts";
import type { Args, Tool } from "./tool.ts";
import { runTool, toolNamed, TOOLS } from "./tools.ts";

export interface RpcMessage {
  id?: unknown;
  method?: string;
  params?: Record<string, unknown>;
}

/** Newest first. */
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const INVALID_PARAMS = -32602;
const UNKNOWN_METHOD = -32601;

const INSTRUCTIONS = `Slate designs are text files (.slate) that hold screens of an app. Use editor_context to see what the person is looking at and agent_tasks for the work they left on layers. requirements_list tells what the design has to do and what is not designed yet; when you design something for a Jira issue, link the layer to its key with requirement_link. Change designs with \`path\` and \`save: true\`, check them with layout_check, and look at the result with design_review, and call agent_task_done for every finished task. Every design comes as \`path\` or as source in \`design\`. Node ids are index paths in the tree (0, 0.1, 0.1.2) and stay the same while the structure does; layout_compute lists them. A change answers with its lines and new problems; an inline design comes back changed below them. Colors are hex, @token or none.`;

/** Tools without `save` change nothing, apart from the picture one can be asked to write. */
const listed = TOOLS.map(({ name, description, inputSchema }) => {
  const canWrite = "save" in inputSchema.properties || "out" in inputSchema.properties;
  return { name, description, inputSchema, annotations: { readOnlyHint: !canWrite, ...(canWrite ? { destructiveHint: false } : {}), openWorldHint: false } };
});

async function answerCall(tool: Tool, args: Args): Promise<object> {
  try {
    const problem = problemWith(args, tool.inputSchema);
    if (problem) throw new Error(problem);
    const { text, image } = await runTool(tool, args);
    return { content: [{ type: "text", text }, ...(image ? [{ type: "image", ...image }] : [])] };
  } catch (error) {
    return { content: [{ type: "text", text: shortened(`Error: ${errorMessage(error)}`) }], isError: true };
  }
}

/** Answers one JSON-RPC message; null when it wants no answer. */
export async function handleMessage({ id, method, params }: RpcMessage): Promise<object | null> {
  if (id === undefined || id === null || !method) return null;
  const result = (value: unknown): object => ({ jsonrpc: "2.0", id, result: value });
  const failure = (code: number, message: string): object => ({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize": {
      const asked = String(params?.protocolVersion ?? "");
      return result({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "slate-layout", title: "Slate", version: "1.2.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "tools/list":
      return result({ tools: listed });
    case "tools/call": {
      const name = String(params?.name ?? "");
      const tool = toolNamed(name);
      return tool ? result(await answerCall(tool, (params?.arguments ?? {}) as Args)) : failure(INVALID_PARAMS, `Unknown tool: ${name}`);
    }
    case "ping":
      return result({});
    default:
      return failure(UNKNOWN_METHOD, `Unknown method ${method}`);
  }
}
