import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleAgentRequest } from "../../server/agent-server.ts";
import { type ClaudeInfo, type ClaudeOptions, claudeInfo, connectClaude, type Run, tryServer } from "../../workspace/agents/claude.ts";

const slate = { command: "bun", args: ["C:/slate/mcp/slate-layout.ts"] };
let dir = "";
let settings = "";
let calls: string[][] = [];

/** Changes the settings file as `claude mcp add` and `claude mcp remove` do. */
const run: Run = async ([, , action, , , ...rest]) => {
  calls.push([action, ...rest]);
  const { mcpServers = {} } = (await Bun.file(settings).json()) as { mcpServers?: Record<string, unknown> };
  if (action === "remove") delete mcpServers[rest[0]];
  else if (rest[0] === "--transport") mcpServers[rest[2]] = { type: "http", url: rest[3] };
  else mcpServers[rest[0]] = { command: rest[2], args: rest.slice(3) };
  await Bun.write(settings, JSON.stringify({ mcpServers }));
  return { code: 0, output: "" };
};
const options = (more: Partial<ClaudeOptions> = {}): ClaudeOptions => ({ slate, run, binary: "claude", settings, ...more });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "slate-claude-"));
  settings = join(dir, ".claude.json");
  calls = [];
});
afterEach(() => rm(dir, { recursive: true, force: true }));

test("tells what Claude Code knows", async () => {
  expect(await claudeInfo(options({ binary: null }))).toEqual({ isFound: false, slate: "missing", atlassian: false });
  await Bun.write(settings, JSON.stringify({ mcpServers: { "slate-layout": slate }, claudeAiMcpEverConnected: ["claude.ai Atlassian MCP"] }));
  expect(await claudeInfo(options())).toEqual({ isFound: true, slate: "ready", atlassian: true });
  expect((await claudeInfo(options({ slate: { ...slate, args: ["elsewhere.ts"] } }))).slate).toBe("other");
});

test("adds the servers and replaces a copy that was moved, leaving the others", async () => {
  await Bun.write(settings, JSON.stringify({ mcpServers: { mine: { command: "x" }, "slate-layout": { command: "bun", args: ["old.ts"] } } }));
  expect((await connectClaude("slate", options())).slate).toBe("ready");
  expect(calls.map(([action]) => action)).toEqual(["remove", "add"]);
  expect((await connectClaude("atlassian", options())).atlassian).toBe(true);
  expect(Object.keys((await Bun.file(settings).json()).mcpServers)).toEqual(["mine", "slate-layout", "atlassian"]);
});

test("passes on why it did not work", async () => {
  const refuse: Run = async () => ({ code: 1, output: "Reading settings\nThe settings are locked" });
  await expect(connectClaude("slate", options({ run: refuse }))).rejects.toThrow("The settings are locked");
  await expect(connectClaude("slate", options({ binary: null }))).rejects.toThrow("not installed");
});

test("tries the server out", async () => {
  const command = { command: process.execPath, args: [join(import.meta.dir, "../../mcp/slate-layout.ts")] };
  expect((await tryServer(command)).tools).toBeGreaterThan(20);
  await expect(tryServer({ command: process.execPath, args: ["-e", "console.error('no such file')"] })).rejects.toThrow("no such file");
});

test("is offered to the editor on this machine only", async () => {
  await Bun.write(settings, "{}");
  const ask = async (init: RequestInit, address = "127.0.0.1"): Promise<Response> =>
    (await handleAgentRequest(new Request("http://localhost:5000/api/agent/claude", init), { address, root: dir, claude: options() }))!;
  expect(((await (await ask({})).json()) as ClaudeInfo).slate).toBe("missing");
  const send = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  expect(((await (await ask(send({ action: "connect", server: "slate" }))).json()) as ClaudeInfo).slate).toBe("ready");
  expect((await ask(send({ action: "connect", server: "rm" }))).ok).toBe(false);
  expect((await ask({}, "192.168.0.7")).status).toBe(403);
});
