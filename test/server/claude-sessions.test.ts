import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type ClaudeSessionOptions, listSessions, readSessionProgress, sendToSession } from "../../workspace/agents/claude-sessions.ts";
import { readReference } from "../../workspace/agents/thread.ts";

const idOf = (digit: number): string => `${String(digit).repeat(8)}-1111-4111-8111-111111111111`;
let root = "";
let sessions = "";
let shop = "";

/** Writes a session that was last used some minutes ago. */
async function write(digit: number, folder: string, minutes: number, rows: object[], origin = "cli"): Promise<void> {
  const place = join(sessions, folder.replace(/[^a-z\d]/gi, "-"));
  await mkdir(place, { recursive: true });
  const file = join(place, `${idOf(digit)}.jsonl`);
  const base = { cwd: folder, entrypoint: origin };
  await writeFile(file, [...rows.map((row) => JSON.stringify({ ...base, ...row })), '{"type":"cut o'].join("\n"));
  const time = Date.now() / 1000 - minutes * 60;
  await utimes(file, time, time);
}
const user = (text: string): object => ({ type: "user", message: { content: text } });
const assistant = (text: string): object => ({ type: "assistant", message: { content: [{ type: "text", text }] } });

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "slate-sessions-"));
  sessions = join(root, "projects");
  shop = join(root, "shop");
  await mkdir(shop);
  await mkdir(join(root, "other"));
  await write(1, join(root, "other"), 5, [user("Explain the parser")]);
  await write(2, shop, 60, [user("Build the\ncheckout"), assistant("Done with it."), { type: "custom-title", customTitle: "Checkout" }], "claude-desktop");
  await write(3, shop, 1, [user("From T3 Code")], "t3-code");
  await write(4, shop, 0, [user("Still typing")]);
});
afterAll(() => rm(root, { recursive: true, force: true }));

describe("sessions of Claude Code", () => {
  test("are listed by name, those of the project first and those of T3 Code left to it", async () => {
    const found = await listSessions([shop], { sessions });
    expect(found.map(({ title, isWorking }) => [title, isWorking])).toEqual([
      ["Still typing", true],
      ["Checkout", false],
      ["Explain the parser", false],
    ]);
    expect(await listSessions([shop], { sessions: join(root, "none") })).toEqual([]);
  });

  test("go on in their folder, may change the design, and tell what came of it", async () => {
    const started: Array<{ args: string[]; folder: string; input: string }> = [];
    const done = Promise.withResolvers<void>();
    async function* work(): AsyncGenerator<string> {
      yield JSON.stringify(assistant("Working on it."));
      await done.promise;
      yield JSON.stringify(assistant("The button is blue."));
      yield JSON.stringify({ type: "result", is_error: false });
    }
    const options: ClaudeSessionOptions = {
      sessions,
      start(args, folder, input) {
        started.push({ args, folder, input });
        return { lines: work(), end: Promise.resolve(null) };
      },
    };
    await sendToSession(idOf(2), "Make it blue", join(root, "designs", "shop.slate"), options);
    const [{ args, folder, input }] = started;
    expect([folder, input]).toEqual([shop, "Make it blue"]);
    expect(args.join(" ")).toContain(`--resume ${idOf(2)}`);
    expect(args.slice(-2)).toEqual(["--add-dir", join(root, "designs")]);
    await Bun.sleep(5);
    expect(await readSessionProgress(idOf(2), options)).toMatchObject({ isWorking: true, reply: "Working on it." });
    await expect(sendToSession(idOf(2), "And red", "x.slate", options)).rejects.toThrow("working in this session");
    done.resolve();
    await Bun.sleep(5);
    expect(await readSessionProgress(idOf(2), options)).toMatchObject({ title: "Checkout", isWorking: false, reply: "The button is blue.", error: null });
  });

  test("say why they could not go on", async () => {
    const options: ClaudeSessionOptions = { sessions, start: () => ({ lines: (async function* () {})(), end: Promise.resolve("You are signed out") }) };
    await sendToSession(idOf(1), "Hello", "x.slate", options);
    await Bun.sleep(5);
    expect(await readSessionProgress(idOf(1), options)).toMatchObject({ isWorking: false, error: "You are signed out" });
    await expect(sendToSession(idOf(9), "Hello", "x.slate", { sessions })).rejects.toThrow("no session with this id");
    await expect(sendToSession("--help", "Hello", "x.slate", { sessions })).rejects.toThrow("not a session");
    await expect(sendToSession(idOf(4), "Hello", "x.slate", { sessions })).rejects.toThrow("working in this session");
  });
});

test("reads what people paste", () => {
  expect(readReference(` ${idOf(1)} `)).toEqual({ agent: "claude", id: idOf(1) });
  expect(readReference(`claude --resume ${idOf(1)}`)).toEqual({ agent: "claude", id: idOf(1) });
  expect(readReference(`C:\\Users\\ann\\.claude\\projects\\C--shop\\${idOf(1)}.jsonl`)).toEqual({ agent: "claude", id: idOf(1) });
  expect(readReference("t3-thread://v2/env-1/thread-12345678")).toEqual({ agent: "t3", id: "thread-12345678" });
  expect(readReference("https://t3.example.com/env/thread-12345678?tab=1")).toEqual({ agent: "t3", id: "thread-12345678" });
  for (const nothing of ["", "--help", "make the button blue", "https://example.com"]) expect(readReference(nothing)).toBeNull();
});
