#!/usr/bin/env bun
/**
 * slate-layout MCP server: the design editor's layout engine and editing tools
 * (layout, flow, JSONForms, layers, tokens, components, checks, PNG and i18n),
 * so a coding LLM (Claude Code, OpenCode, ...) can inspect, change, check and
 * render a .slate design without brittle text editing.
 *
 * Same minimal stdio protocol loop as the other local MCP servers
 * (newline-delimited JSON-RPC 2.0).
 *
 * Tools take the design inline (`design`) or from a file (`path`). Edits
 * return the updated design source, or write it back to the file with `save`.
 * `editor_context` tells what is open and selected in the running editor.
 *
 * The editor's server answers the same messages over HTTP at /mcp.
 */

import { handleMessage, type RpcMessage } from "./rpc.ts";

if (import.meta.main) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const piece of Bun.stdin.stream()) {
    buffer += decoder.decode(piece, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let message: RpcMessage;
      try {
        message = JSON.parse(line) as RpcMessage;
      } catch {
        continue;
      }
      const answer = await handleMessage(message);
      if (answer) process.stdout.write(`${JSON.stringify(answer)}\n`);
    }
  }
}
