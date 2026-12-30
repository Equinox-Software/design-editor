// Connects the editor with coding agents: threads in T3 Code, the MCP server
// over HTTP and what is open and selected, which that server tells agents.
//
//   GET  /api/agent                        what is available on this machine
//   PUT  /api/agent/context                what is open and selected { file, isDirty, selection, tags }
//   GET  /api/agent/places?project=        folders an agent can work in
//   GET  /api/agent/threads?project=       the same with the threads to continue in each
//   POST /api/agent/threads                start one { project, path, place, title, message }
//   GET  /api/agent/threads/<id>           how far it is
//   POST /api/agent/threads/<id>           go on in it { project, path, message }
//   GET  /api/agent/claude                 whether Claude Code has the MCP servers
//   POST /api/agent/claude                 { action: "connect", server } or { action: "try" }
//   POST /mcp                              MCP (streamable HTTP, without sessions)
//
// An agent can change files and run commands, so all of this only answers
// requests from this machine that are addressed to this machine.

import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { writeEditorContext, type EditorContext } from "../workspace/editor-context.ts";
import { handleMessage } from "../mcp/rpc.ts";
import { type ClaudeOptions, claudeInfo, connectClaude, type McpCommand, tryServer } from "./claude.ts";
import { isLocalRequest } from "./local-requests.ts";
import { jsonBody } from "./http.ts";
import { projectsRoot, readProject } from "../workspace/files.ts";
import { listThreads, readProgress, runT3, sendToThread, startThread, t3Binary, type T3Run } from "./t3.ts";

export interface AgentServerOptions {
  /** The address the request came from; null when unknown. */
  address: string | null;
  root?: string;
  run?: T3Run;
  claude?: Partial<ClaudeOptions>;
}

const ROOT = join(import.meta.dir, "..");
const MCP_SCRIPT = join(ROOT, "mcp", "slate-layout.ts");
const FORMAT_DOCS = join(ROOT, "docs", "design-editor.md");

/** Named in full where a program started by another one would not find it. */
const mcpCommand = (): McpCommand => ({ command: Bun.which("bun") ? "bun" : process.execPath, args: [MCP_SCRIPT] });

export type Place = "code" | "design";

/** The folders an agent can work in: the connected codebase and the project with the designs. */
async function placesOf(root: string, name: string): Promise<Array<{ place: Place; folder: string; label: string }>> {
  const project = await readProject(root, name);
  const code = project.codebase?.exists ? [{ place: "code" as const, folder: project.codebase.path, label: project.codebase.name }] : [];
  return [...code, { place: "design", folder: project.path, label: `${project.name} designs` }];
}

/** The instruction, with what an agent needs to know to change the design. */
export function agentMessage(message: string, file: string): string {
  return `${message.trim()}

---
The design is the text file ${file}
- Edit that file to change the design. The editor has it open and shows every saved change at once.
- Its format is explained in ${FORMAT_DOCS}
- A line \`task "…"\` in a layer is an open task. Remove the line when the task is done.
- With the MCP tools of \`slate-layout\` you can measure, check and change layouts: pass the file as \`path\` and \`save: true\`.
`;
}

function readContext(body: Record<string, unknown>): EditorContext {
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

async function handleMcp(request: Request): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
  const answer = await handleMessage((await request.json()) as Parameters<typeof handleMessage>[0]);
  return answer === null ? new Response(null, { status: 202 }) : Response.json(answer);
}

export async function handleAgentRequest(
  request: Request,
  { address, root = projectsRoot(), run = runT3, claude }: AgentServerOptions,
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const isMcp = path === "/mcp";
  if (!isMcp && path !== "/api/agent" && !path.startsWith("/api/agent/")) return null;
  if (!isLocalRequest(request, address)) return Response.json({ error: "coding agents can only be used from the machine the editor runs on" }, { status: 403 });

  try {
    if (isMcp) return await handleMcp(request);

    if (path === "/api/agent" && request.method === "GET") {
      return Response.json({ t3: t3Binary() !== null, mcp: { ...mcpCommand(), url: `${url.origin}/mcp` } });
    }

    if (path === "/api/agent/context" && request.method === "PUT") {
      await writeEditorContext(root, readContext(await jsonBody(request)));
      return Response.json({ ok: true });
    }

    if (path === "/api/agent/claude") {
      const options = { slate: mcpCommand(), ...claude };
      if (request.method === "GET") return Response.json(await claudeInfo(options));
      if (request.method !== "POST") return new Response("Not found", { status: 404 });
      const { action, server } = await jsonBody(request);
      if (action === "try") return Response.json(await tryServer(options.slate));
      if (action === "connect" && (server === "slate" || server === "atlassian")) return Response.json(await connectClaude(server, options));
      throw new Error("unknown action");
    }

    if ((path === "/api/agent/places" || path === "/api/agent/threads") && request.method === "GET") {
      const places = await placesOf(root, url.searchParams.get("project") ?? "");
      if (path === "/api/agent/places") return Response.json({ places: places.map(({ place, label }) => ({ place, label, threads: [] })) });
      return Response.json({
        places: await Promise.all(places.map(async ({ place, folder, label }) => ({ place, label, threads: (await listThreads(folder, run)) ?? [] }))),
      });
    }

    const target = async (body: Record<string, unknown>): Promise<{ file: string; message: string; name: string }> => {
      const name = String(body.project ?? "");
      const relative = String(body.path ?? "");
      const project = await readProject(root, name);
      if (!project.files.some((file) => file.path === relative)) throw new Error(`no file "${relative}" in ${name}`);
      const message = String(body.message ?? "").trim();
      if (!message) throw new Error("the instruction is empty");
      return { name, file: resolve(project.path, relative), message };
    };

    if (path === "/api/agent/threads" && request.method === "POST") {
      const body = await jsonBody(request);
      const { name, file, message } = await target(body);
      const places = await placesOf(root, name);
      const { folder } = places.find(({ place }) => place === body.place) ?? places[0];
      return Response.json(await startThread(folder, String(body.title ?? ""), agentMessage(message, file), run), { status: 201 });
    }

    const id = /^\/api\/agent\/threads\/([\w-]+)$/.exec(path)?.[1];
    if (id && request.method === "GET") return Response.json(await readProgress(homedir(), id, run));
    if (id && request.method === "POST") {
      const { file, message } = await target(await jsonBody(request));
      await sendToThread(homedir(), id, agentMessage(message, file), run);
      return Response.json({ ok: true });
    }
    return new Response("Not found", { status: 404 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
