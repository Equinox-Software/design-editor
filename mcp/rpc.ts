// Answers the messages of an agent (JSON-RPC, Model Context Protocol).

import { callWithContent } from "./call.ts";
import { INSTRUCTIONS, TOOLS } from "./definitions.ts";

export interface RpcMessage {
  id?: unknown;
  method?: string;
  params?: Record<string, unknown>;
}

/** Answers one JSON-RPC message; null when it wants no answer. */
export async function handleMessage({ id, method, params }: RpcMessage): Promise<object | null> {
  if (id === undefined || id === null || !method) return null;
  const result = (value: unknown): object => ({ jsonrpc: "2.0", id, result: value });
  switch (method) {
    case "initialize":
      return result({
        protocolVersion: String(params?.protocolVersion ?? "2025-06-18"),
        capabilities: { tools: {} },
        serverInfo: { name: "slate-layout", version: "1.1.0" },
        instructions: INSTRUCTIONS,
      });
    case "tools/list":
      return result({ tools: TOOLS });
    case "tools/call":
      try {
        const { text, image } = await callWithContent(String(params?.name ?? ""), (params?.arguments ?? {}) as Record<string, unknown>);
        return result({ content: [{ type: "text", text }, ...(image ? [{ type: "image", ...image }] : [])] });
      } catch (error) {
        return result({ content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }], isError: true });
      }
    case "ping":
      return result({});
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method ${method}` } };
  }
}
