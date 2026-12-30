// Goes on with sessions of Claude Code. The terminal, the editors' extensions
// and the Code tab of Claude Desktop all keep them in one folder of the person,
// a file of JSON lines each, and `claude --resume` continues any of them.

import { existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import type { AgentProgress, AgentThread } from "./thread.ts";

export interface ClaudeSessionOptions {
  /** The folder with the sessions of all projects. */
  sessions?: string;
  /** Starts Claude Code, with the instruction on its input. */
  start?: (args: string[], folder: string, input: string) => { lines: AsyncIterable<string>; end: Promise<string | null> };
}

const ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const MAX_SESSIONS = 8;
/** Files looked at to find that many. */
const MAX_FILES = 60;
/** The part of a file read at its start and at its end: some are hundreds of megabytes long. */
const PART = 128 * 1024;
/** A session that wrote this recently is at work in another window. */
const BUSY = 10_000;

const sessionsFolder = (): string => join(process.env.CLAUDE_CONFIG_DIR?.trim() || join(homedir(), ".claude"), "projects");

interface Row {
  type?: string;
  cwd?: string;
  entrypoint?: string;
  customTitle?: string;
  aiTitle?: string;
  summary?: string;
  lastPrompt?: string;
  isSidechain?: boolean;
  message?: { content?: string | Array<{ type?: string; text?: string }> };
}

/** The lines that are whole; a part of a file starts and ends anywhere. */
const readRows = (text: string): Row[] =>
  text.split("\n").flatMap((line) => {
    try {
      const row: unknown = JSON.parse(line);
      return row && typeof row === "object" ? [row] : [];
    } catch {
      return [];
    }
  });

const saidIn = ({ message }: Row): string =>
  typeof message?.content === "string"
    ? message.content
    : (message?.content ?? [])
        .flatMap(({ type, text }) => (type === "text" && text ? [text] : []))
        .join("\n")
        .trim();

const shorten = (text: string): string => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 80 ? `${line.slice(0, 79)}…` : line;
};

interface Session extends AgentThread {
  folder: string;
  /** What started it, in the words of Claude Code. */
  origin: string;
  reply: string | null;
}

async function readSession(path: string, changedAt: number): Promise<Session | null> {
  const file = Bun.file(path);
  const [head, tail] = (await Promise.all([file.slice(0, PART).text(), file.slice(Math.max(0, file.size - PART)).text()])).map(readRows);
  const rows = [...head, ...tail];
  const folder = rows.findLast(({ cwd }) => cwd)?.cwd;
  if (!folder) return null;
  const last = <K extends keyof Row>(key: K): Row[K] => tail.findLast((row) => row[key])?.[key] ?? head.findLast((row) => row[key])?.[key];
  const first = head.find((row) => row.type === "user" && !row.isSidechain && saidIn(row));
  const isWorking = Date.now() - changedAt < BUSY;
  const answer = tail.findLast((row) => row.type === "assistant" && !row.isSidechain && saidIn(row));
  return {
    id: basename(path, ".jsonl"),
    agent: "claude",
    title: shorten(last("customTitle") ?? last("aiTitle") ?? last("summary") ?? last("lastPrompt") ?? (first ? saidIn(first) : "")) || basename(folder),
    link: null,
    isWorking,
    isWaiting: false,
    folder,
    origin: head.find(({ entrypoint }) => entrypoint)?.entrypoint ?? "",
    reply: answer ? saidIn(answer) : null,
  };
}

const isSame = (one: string, other: string): boolean => {
  const plain = (path: string): string => path.replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
  return plain(one) === plain(other);
};

const publicPart = ({ id, agent, title, link, isWorking, isWaiting }: AgentThread): AgentThread => ({ id, agent, title, link, isWorking, isWaiting });

/** The newest sessions people started themselves, those of the given folders first. T3 Code lists its own. */
export async function listSessions(folders: string[], { sessions = sessionsFolder() }: ClaudeSessionOptions = {}): Promise<AgentThread[]> {
  if (!existsSync(sessions)) return [];
  const files = await Array.fromAsync(new Bun.Glob("*/*.jsonl").scan({ cwd: sessions, absolute: true }));
  const dated = await Promise.all(files.map(async (path) => ({ path, time: (await stat(path).catch(() => null))?.mtimeMs ?? 0 })));
  const newest = dated.sort((a, b) => b.time - a.time).slice(0, MAX_FILES);
  const found = (await Promise.all(newest.map(({ path, time }) => readSession(path, time).catch(() => null)))).filter(
    (session): session is Session => session !== null && !/^(?:t3-code|sdk-(?:ts|py))$/.test(session.origin),
  );
  const isNear = ({ folder }: Session): boolean => folders.some((other) => isSame(folder, other));
  return [...found.filter(isNear), ...found.filter((session) => !isNear(session))].slice(0, MAX_SESSIONS).map(publicPart);
}

async function findSession(id: string, { sessions = sessionsFolder() }: ClaudeSessionOptions): Promise<Session> {
  if (!ID.test(id)) throw new Error("this is not a session of Claude Code");
  for await (const path of new Bun.Glob(`*/${id}.jsonl`).scan({ cwd: sessions, absolute: true })) {
    const session = await readSession(path, (await stat(path)).mtimeMs);
    if (session) return session;
  }
  throw new Error("Claude Code has no session with this id on this machine");
}

/** What Slate itself started and what came of it. */
const runs = new Map<string, { isWorking: boolean; reply: string | null; error: string | null }>();

/** Without what tells a program that it runs inside of Claude Code. */
const ownEnvironment = (): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^CLAUDECODE$|^CLAUDE_CODE_(?!OAUTH|USE)/.test(name)));

async function* linesOf(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const part of stream) {
    const lines = (rest + decoder.decode(part, { stream: true })).split("\n");
    rest = lines.pop()!;
    yield* lines;
  }
  if (rest) yield rest;
}

const startClaude: NonNullable<ClaudeSessionOptions["start"]> = (args, folder, input) => {
  const binary = Bun.which("claude");
  if (!binary) throw new Error("Claude Code is not installed on this machine");
  const child = Bun.spawn([binary, ...args], {
    cwd: folder,
    env: ownEnvironment(),
    stdin: new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
  });
  const problem = new Response(child.stderr).text();
  return {
    lines: linesOf(child.stdout),
    end: child.exited.then(async (code) => (code === 0 ? null : (await problem).trim().split("\n")[0] || `claude ended with code ${code}`)),
  };
};

/** Hands an instruction to a session, which works on until it is done. It may change files in its folder and beside the design. */
export async function sendToSession(id: string, message: string, design: string, options: ClaudeSessionOptions = {}): Promise<void> {
  const { folder, isWorking } = await findSession(id, options);
  if (runs.get(id)?.isWorking || isWorking) throw new Error("Claude is working in this session. Try again when it is done.");
  if (!existsSync(folder)) throw new Error(`the folder of this session is gone: ${folder}`);
  const run = { isWorking: true, reply: null as string | null, error: null as string | null };
  const args = ["-p", "--resume", id, "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits"];
  const { lines, end } = (options.start ?? startClaude)([...args, "--allowedTools", "mcp__slate-layout", "--add-dir", dirname(design)], folder, message);
  runs.set(id, run);
  void (async () => {
    for await (const line of lines) {
      const [row] = readRows(line) as Array<Row & { is_error?: boolean; result?: string }>;
      if (row?.type === "assistant") run.reply = saidIn(row) || run.reply;
      if (row?.type === "result" && row.is_error) run.error = row.result || "Claude stopped";
    }
    run.error ??= await end;
  })()
    .catch((cause: unknown) => (run.error = cause instanceof Error ? cause.message : String(cause)))
    .finally(() => (run.isWorking = false));
}

export async function readSessionProgress(id: string, options: ClaudeSessionOptions = {}): Promise<AgentProgress> {
  const session = await findSession(id, options);
  const run = runs.get(id);
  return { ...publicPart(session), isWorking: run ? run.isWorking : session.isWorking, reply: run ? run.reply : session.reply, error: run?.error ?? null };
}
