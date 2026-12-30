// Gives Claude Code the MCP server of the editor, and Atlassian's for Jira and
// Confluence, and tries out the first. What Claude knows is read from its own
// settings file; changes go through its command line.

import { homedir } from "node:os";
import { join } from "node:path";

export type ClaudeServer = "slate" | "atlassian";

export interface McpCommand {
  command: string;
  args: string[];
}

export interface ClaudeInfo {
  /** Claude Code is installed on this machine. */
  isFound: boolean;
  /** `other` starts a different copy of Slate, such as one that was moved. */
  slate: "ready" | "other" | "missing";
  atlassian: boolean;
}

export type Run = (command: string[], timeout: number) => Promise<{ code: number | null; output: string }>;

export interface ClaudeOptions {
  slate: McpCommand;
  run?: Run;
  binary?: string | null;
  settings?: string;
}

const runCommand: Run = async (command, timeout) => {
  const child = Bun.spawn(command, { stdin: "ignore", stdout: "pipe", stderr: "pipe", env: process.env, timeout, windowsHide: true });
  const [out, problem, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code: child.signalCode ? null : code, output: problem.trim() || out };
};

const NAMES: Record<ClaudeServer, string> = { slate: "slate-layout", atlassian: "atlassian" };
const ATLASSIAN = "https://mcp.atlassian.com/v2/mcp";
const TIMEOUT = 30_000;

export const claudeBinary = (): string | null => Bun.which("claude");
const settingsFile = (): string => join(process.env.CLAUDE_CONFIG_DIR?.trim() || homedir(), ".claude.json");

interface KnownServer {
  command?: string;
  args?: string[];
  url?: string;
}

async function knownServers(file: string): Promise<{ servers: Record<string, KnownServer>; connectors: string[] }> {
  try {
    const { mcpServers = {}, claudeAiMcpEverConnected = [] } = (await Bun.file(file).json()) as {
      mcpServers?: Record<string, KnownServer>;
      claudeAiMcpEverConnected?: string[];
    };
    return { servers: mcpServers, connectors: claudeAiMcpEverConnected };
  } catch {
    return { servers: {}, connectors: [] };
  }
}

export async function claudeInfo({ slate, binary = claudeBinary(), settings = settingsFile() }: ClaudeOptions): Promise<ClaudeInfo> {
  const { servers, connectors } = await knownServers(settings);
  const known = servers[NAMES.slate];
  const isSame = known?.command === slate.command && JSON.stringify(known.args ?? []) === JSON.stringify(slate.args);
  return {
    isFound: binary !== null,
    slate: !known ? "missing" : isSame ? "ready" : "other",
    atlassian: Object.values(servers).some(({ url }) => url?.startsWith("https://mcp.atlassian.com/")) || connectors.some((name) => /atlassian/i.test(name)),
  };
}

export async function connectClaude(server: ClaudeServer, options: ClaudeOptions): Promise<ClaudeInfo> {
  const { slate, run = runCommand, binary = claudeBinary() } = options;
  if (!binary) throw new Error("Claude Code is not installed on this machine");
  const name = NAMES[server];
  if (server === "slate" && (await claudeInfo(options)).slate === "other") await run([binary, "mcp", "remove", "--scope", "user", name], TIMEOUT);
  const target = server === "slate" ? [name, "--", slate.command, ...slate.args] : ["--transport", "http", name, ATLASSIAN];
  const { code, output } = await run([binary, "mcp", "add", "--scope", "user", ...target], TIMEOUT);
  const info = await claudeInfo(options);
  if (code !== 0 && !(server === "slate" ? info.slate === "ready" : info.atlassian))
    throw new Error(output.trim().split("\n").at(-1) || "Claude Code did not take it");
  return info;
}

/** Starts the MCP server the way Claude does and asks what it can do. */
export async function tryServer({ command, args }: McpCommand, timeout = 15_000): Promise<{ tools: number; ms: number }> {
  const started = performance.now();
  const child = Bun.spawn([command, ...args], { stdin: "pipe", stdout: "pipe", stderr: "pipe", env: process.env, windowsHide: true });
  const timer = setTimeout(() => child.kill(), timeout);
  try {
    const messages = [
      { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "slate-editor", version: "1" } } },
      { id: 2, method: "tools/list" },
    ];
    void child.stdin.write(messages.map((message) => `${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`).join(""));
    await child.stdin.end();
    const lines = (await new Response(child.stdout).text()).split("\n").filter(Boolean);
    const answers = lines.map((line) => JSON.parse(line) as { id?: number; result?: { tools?: unknown[] } });
    const tools = answers.find(({ id }) => id === 2)?.result?.tools?.length;
    if (!tools) throw new Error((await new Response(child.stderr).text()).trim().split("\n").at(-1) || "The server did not answer");
    return { tools, ms: Math.round(performance.now() - started) };
  } finally {
    clearTimeout(timer);
    child.kill();
  }
}
