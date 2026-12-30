// Talks to T3 Code through its command line tool, to have a coding agent work
// on a design in a thread that can be watched and answered there.
//
// Texts written by people only go in over stdin: on Windows the tool is a
// batch file, whose arguments a shell would interpret.

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export interface T3Thread {
  id: string;
  title: string;
  /** Opens the thread in T3 Code. */
  link: string | null;
  isWorking: boolean;
  isWaiting: boolean;
}

export interface T3Progress extends T3Thread {
  /** What the agent said last. */
  reply: string | null;
  error: string | null;
}

export type T3Run = (folder: string, args: string[], input?: string) => Promise<unknown>;

/** The tool named by T3_BIN, else the installed one; null without T3 Code. */
export function t3Binary(env: Record<string, string | undefined> = process.env): string | null {
  const configured = env.T3_BIN?.trim();
  if (configured) return existsSync(configured) ? configured : null;
  const installed = join(homedir(), ".t3", "bin", process.platform === "win32" ? "t3.cmd" : "t3");
  return existsSync(installed) ? installed : Bun.which("t3");
}

const TIMEOUT = 30_000;

/** What went wrong, without the time and level a log line starts with. */
const firstLine = (output: string): string =>
  output
    .trim()
    .split("\n")[0]
    .replace(/^\[[\d:.]+\] \w+ \(#\d+\): /, "");

/** Runs the tool in a folder and reads the JSON it prints. */
export const runT3: T3Run = async (folder, args, input = "") => {
  const binary = t3Binary();
  if (!binary) throw new Error("T3 Code is not installed on this machine");
  const child = Bun.spawn([binary, ...args, "--json"], {
    cwd: folder,
    env: process.env,
    stdin: new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
    timeout: TIMEOUT,
    windowsHide: true,
  });
  const [out, problem, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (child.signalCode) throw new Error("T3 Code did not answer");
  if (code !== 0) throw new Error(firstLine(problem) || firstLine(out) || `t3 ended with code ${code}`);
  try {
    return JSON.parse(out);
  } catch {
    throw new Error("T3 Code gave an answer this version of Slate does not understand");
  }
};

type Json = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

/** Statuses of a thread nobody works in. */
const RESTING = new Set(["idle", "completed", "failed", "cancelled", "interrupted", "rolled_back"]);

const webLink = (value: unknown): string | null => (typeof value === "string" && /^https?:\/\//.test(value) ? value : null);

function readThread(value: Json): T3Thread {
  const status = text(value.status) ?? "idle";
  const isWaiting = value.waitingForInput === true || Number(value.pendingRequestCount ?? 0) > 0;
  return {
    id: text(value.threadId) ?? "",
    title: text(value.title) ?? "Untitled",
    link: webLink(value.link),
    isWorking: !RESTING.has(status) && !isWaiting,
    isWaiting,
  };
}

function checkId(id: string): string {
  if (!/^[\w-]{8,80}$/.test(id) || id.startsWith("-")) throw new Error("this is not a T3 Code thread");
  return id;
}

/** Only letters, digits and a little punctuation, nothing a shell gives a meaning. */
export const safeTitle = (title: string): string =>
  title
    .replace(/[^\p{L}\p{N} .,:()_-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70);

const MAX_THREADS = 8;

/** The open threads of the project a folder belongs to, newest first; null when T3 Code does not know the folder. */
export async function listThreads(folder: string, run: T3Run = runT3): Promise<T3Thread[] | null> {
  try {
    const threads = (await run(folder, ["thread", "list"])) as Json[];
    return threads
      .filter((thread) => thread.settled !== true && thread.archived !== true)
      .slice(0, MAX_THREADS)
      .map(readThread);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("No T3 Code project matches")) return null;
    throw error;
  }
}

export async function startThread(folder: string, title: string, message: string, run: T3Run = runT3): Promise<T3Thread> {
  if ((await listThreads(folder, run)) === null) await run(folder, ["project", "add", "."]);
  const started = (await run(folder, ["thread", "start", ".", "-", "--title", `Design: ${safeTitle(title) || "changes"}`], message)) as Json;
  const thread = readThread({ title, ...started });
  if (!thread.id) throw new Error("T3 Code did not say which thread it started");
  return { ...thread, isWorking: true };
}

export async function sendToThread(folder: string, id: string, message: string, run: T3Run = runT3): Promise<void> {
  await run(folder, ["thread", "send", checkId(id), "-"], message);
}

export async function readProgress(folder: string, id: string, run: T3Run = runT3): Promise<T3Progress> {
  const { thread, messages, error } = (await run(folder, ["thread", "show", checkId(id), "--messages", "6"])) as {
    thread: Json;
    messages?: Json[];
    error?: unknown;
  };
  const said = messages?.findLast((message) => message.role === "assistant" && (!thread.latestRunId || message.runId === thread.latestRunId));
  return { ...readThread(thread), reply: text(said?.text), error: text(error) };
}
