// Connects the editor with coding agents: threads in T3 Code, the MCP server
// over HTTP and what is open and selected, which that server tells agents.

import { homedir } from "node:os";
import { join } from "node:path";
import { handleMessage } from "../mcp/rpc.ts";
import { type ClaudeOptions, claudeInfo, connectClaude, type McpCommand, tryServer } from "../workspace/agents/claude.ts";
import { type EditorContext, writeEditorContext } from "../workspace/agents/editor-context.ts";
import { agentMessage, designFor, placesOf } from "../workspace/agents/instructions.ts";
import { listThreads, readProgress, runT3, sendToThread, startThread, t3Binary, type T3Run } from "../workspace/agents/t3.ts";
import { projectsRoot } from "../workspace/paths.ts";
import type { Body } from "./requests.ts";
import { createRouter, onlyLocal } from "./router.ts";

interface AgentContext {
  /** The address the request came from; null when unknown. */
  address: string | null;
  root: string;
  run: T3Run;
  claude?: Partial<ClaudeOptions>;
}

const MCP_SCRIPT = join(import.meta.dir, "../mcp/slate-layout.ts");

/** Named in full where a program started by another one would not find it. */
const mcpCommand = (): McpCommand => ({ command: Bun.which("bun") ? "bun" : process.execPath, args: [MCP_SCRIPT] });

function readContext(body: Body): EditorContext {
  const ids = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && /^\d+(\.\d+)*$/.test(id)) : [];
  const file = body.file as { project?: unknown; path?: unknown } | null;
  return {
    file: typeof file?.project === "string" && typeof file.path === "string" ? { project: file.project, path: file.path } : null,
    isDirty: body.isDirty === true,
    selection: ids(body.selection),
    tags: ids(body.tags),
    updatedAt: new Date().toISOString(),
  };
}

const route = createRouter<AgentContext>(
  {
    // What is available on this machine.
    "GET /api/agent": ({ url }) => ({ t3: t3Binary() !== null, mcp: { ...mcpCommand(), url: `${url.origin}/mcp` } }),
    // What is open and selected { file, isDirty, selection, tags }.
    "PUT /api/agent/context": async ({ root, body }) => {
      await writeEditorContext(root, readContext(await body()));
      return { ok: true };
    },

    // Whether Claude Code has the MCP servers.
    "GET /api/agent/claude": ({ claude }) => claudeInfo({ slate: mcpCommand(), ...claude }),
    // { action: "connect", server } or { action: "try" }
    "POST /api/agent/claude": async ({ claude, body }) => {
      const options = { slate: mcpCommand(), ...claude };
      const { action, server } = await body();
      if (action === "try") return tryServer(options.slate);
      if (action === "connect" && (server === "slate" || server === "atlassian")) return connectClaude(server, options);
      throw new Error("unknown action");
    },

    // Folders an agent can work in (?project=).
    "GET /api/agent/places": async ({ root, query }) => {
      const places = await placesOf(root, query.get("project") ?? "");
      return { places: places.map(({ place, label }) => ({ place, label, threads: [] })) };
    },
    // The same with the threads to continue in each.
    "GET /api/agent/threads": async ({ root, run, query }) => {
      const places = await placesOf(root, query.get("project") ?? "");
      return { places: await Promise.all(places.map(async ({ place, folder, label }) => ({ place, label, threads: (await listThreads(folder, run)) ?? [] }))) };
    },
    // Starts one { project, path, place, title, message }.
    "POST /api/agent/threads": async ({ root, run, body }) => {
      const input = await body();
      const { name, file, message } = await designFor(root, input);
      const places = await placesOf(root, name);
      const { folder } = places.find(({ place }) => place === input.place) ?? places[0];
      return Response.json(await startThread(folder, String(input.title ?? ""), agentMessage(message, file), run), { status: 201 });
    },
    // How far it is.
    "GET /api/agent/threads/(?<id>[\\w-]+)": ({ run, params }) => readProgress(homedir(), params.id, run),
    // Goes on in it { project, path, message }.
    "POST /api/agent/threads/(?<id>[\\w-]+)": async ({ root, run, params, body }) => {
      const { file, message } = await designFor(root, await body());
      await sendToThread(homedir(), params.id, agentMessage(message, file), run);
      return { ok: true };
    },

    // MCP (streamable HTTP, without sessions).
    "POST /mcp": async ({ request }) => {
      const answer = await handleMessage((await request.json()) as Parameters<typeof handleMessage>[0]);
      return answer ?? new Response(null, { status: 202 });
    },
    "* /mcp": () => new Response(null, { status: 405, headers: { allow: "POST" } }),
  },
  // An agent can change files and run commands.
  { owns: /^\/(?:mcp$|api\/agent(?:\/|$))/, refuse: onlyLocal("coding agents can only be used") },
);

type AgentServerOptions = Pick<AgentContext, "address"> & Partial<AgentContext>;

export const handleAgentRequest = (request: Request, { root = projectsRoot(), run = runT3, ...rest }: AgentServerOptions): Promise<Response | null> =>
  route(request, { root, run, ...rest });
