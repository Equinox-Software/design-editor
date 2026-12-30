// Answers the messages of an agent (JSON-RPC, Model Context Protocol).

import { callWithContent } from "./call.ts";
import { problemWith } from "./check-args.ts";
import { INSTRUCTIONS, TOOLS } from "./definitions.ts";

export interface RpcMessage {
  id?: unknown;
  method?: string;
  params?: Record<string, unknown>;
}

/** Newest first. */
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const INVALID_PARAMS = -32602;
const UNKNOWN_METHOD = -32601;

const toolsByName = new Map(TOOLS.map((tool) => [tool.name, tool]));
/** Tools without `save` change nothing, apart from the picture one can be asked to write. */
const listed = TOOLS.map((tool) => {
  const canWrite = "save" in tool.inputSchema.properties || "out" in tool.inputSchema.properties;
  return { ...tool, annotations: { readOnlyHint: !canWrite, ...(canWrite ? { destructiveHint: false } : {}), openWorldHint: false } };
});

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
      const tool = toolsByName.get(String(params?.name ?? ""));
      if (!tool) return failure(INVALID_PARAMS, `Unknown tool: ${String(params?.name ?? "")}`);
      const args = (params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const problem = problemWith(args, tool.inputSchema);
        if (problem) throw new Error(problem);
        const { text, image } = await callWithContent(tool.name, args);
        return result({ content: [{ type: "text", text }, ...(image ? [{ type: "image", ...image }] : [])] });
      } catch (error) {
        return result({ content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }], isError: true });
      }
    }
    case "ping":
      return result({});
    default:
      return failure(UNKNOWN_METHOD, `Unknown method ${method}`);
  }
}
