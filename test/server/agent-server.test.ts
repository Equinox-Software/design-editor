import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleAgentRequest } from "../../server/agent-server.ts";
import { writeEditorContext } from "../../workspace/agents/editor-context.ts";
import { describeEditor, describeProjects } from "../../mcp/editor.ts";
import { safeTitle, type T3Run } from "../../workspace/agents/t3.ts";

const DESIGN = 'name "Shop"\n\nframe "Login" 0 0 320 480 {\n  rect "Button" 24 264 272 44 {\n    task "Show a spinner"\n  }\n}\n';
const LOCAL = "127.0.0.1";
const THREAD = "522e4d5a-87ee-4cb5-9b9f-c1dc21906351";

let root = "";
let code = "";
let calls: Array<{ folder: string; args: string[]; input?: string }> = [];
let isKnown = true;

const run: T3Run = async (folder, args, input) => {
  calls.push({ folder, args, input });
  const command = args.slice(0, 2).join(" ");
  if (command === "thread list") {
    if (!isKnown) throw new Error(`No T3 Code project matches '${folder}'.`);
    return [
      { threadId: THREAD, title: "Login", status: "completed", link: "https://app.t3.codes/threads/a/b" },
      { threadId: "old-thread", title: "Old", status: "completed", settled: true },
    ];
  }
  if (command === "thread start") return { threadId: THREAD, runId: "run-1", link: "javascript:alert(1)" };
  if (command === "thread show") {
    return {
      thread: { threadId: THREAD, title: "Login", status: "running", latestRunId: "run-2", pendingRequestCount: 0 },
      messages: [
        { role: "assistant", runId: "run-1", text: "Earlier" },
        { role: "user", runId: "run-2", text: "Go on" },
      ],
      error: null,
    };
  }
  return {};
};

const ask = (path: string, init: RequestInit = {}, address: string | null = LOCAL, host = "localhost:5000") =>
  handleAgentRequest(new Request(`http://${host}${path}`, init), { address, root, run });
const post = (path: string, body: unknown, method = "POST") =>
  ask(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "slate-agent-"));
  code = await mkdtemp(join(tmpdir(), "slate-code-"));
  await mkdir(join(root, "shop"));
  await Bun.write(join(root, "shop", "login.slate"), DESIGN);
  calls = [];
  isKnown = true;
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(code, { recursive: true, force: true });
});

describe("who may use coding agents", () => {
  test("only this machine, addressed as this machine", async () => {
    expect((await ask("/api/agent"))!.status).toBe(200);
    expect((await ask("/api/agent", {}, "192.168.1.20"))!.status).toBe(403);
    expect((await ask("/api/agent", {}, null))!.status).toBe(403);
    expect((await ask("/api/agent", {}, LOCAL, "attacker.example:5000"))!.status).toBe(403);
    expect((await ask("/mcp", { method: "POST", headers: { origin: "https://attacker.example" }, body: "{}" }))!.status).toBe(403);
  });

  test("other paths are left to the rest of the server", async () => {
    expect(await ask("/api/projects")).toBeNull();
    expect(await ask("/api/agents")).toBeNull();
  });
});

describe("T3 Code threads", () => {
  test("lists the open threads of every folder of the project", async () => {
    await Bun.write(join(root, "shop", ".slate-workspace.json"), JSON.stringify({ version: 1, codebase: { path: code, connectedAt: "" } }));
    const { places } = await (await ask("/api/agent/threads?project=shop"))!.json();
    expect(places.map((place: { place: string }) => place.place)).toEqual(["code", "design"]);
    expect(places[0].threads).toEqual([
      { id: THREAD, agent: "t3", title: "Login", link: "https://app.t3.codes/threads/a/b", isWorking: false, isWaiting: false },
    ]);
    expect(calls.map((call) => call.folder)).toEqual([code, join(root, "shop")]);
  });

  test("starts a thread with the instruction over stdin and the path of the design", async () => {
    const response = await post("/api/agent/threads", {
      project: "shop",
      path: "login.slate",
      place: "design",
      title: 'Login" & del *',
      message: 'Make the button blue & "bold"',
    });
    expect(response!.status).toBe(201);
    expect(await response!.json()).toMatchObject({ id: THREAD, link: null, isWorking: true });
    const start = calls.at(-1)!;
    expect(start.args).toEqual(["thread", "start", ".", "-", "--title", "Design: Login del"]);
    expect(start.input).toStartWith('Make the button blue & "bold"\n');
    expect(start.input).toContain(join(root, "shop", "login.slate"));
  });

  test("adds the folder as a project when T3 Code does not know it", async () => {
    isKnown = false;
    await post("/api/agent/threads", { project: "shop", path: "login.slate", message: "Go" });
    expect(calls.map((call) => call.args.slice(0, 2).join(" "))).toEqual(["thread list", "project add", "thread start"]);
  });

  test("refuses files that are not designs of the project, and empty instructions", async () => {
    expect((await post("/api/agent/threads", { project: "shop", path: "../secret.txt", message: "Go" }))!.status).toBe(400);
    expect((await post("/api/agent/threads", { project: "shop", path: "login.slate", message: " " }))!.status).toBe(400);
    expect(calls).toEqual([]);
  });

  test("tells how far the thread is, without the answer to an earlier message", async () => {
    expect(await (await ask(`/api/agent/threads/${THREAD}`))!.json()).toMatchObject({ isWorking: true, isWaiting: false, reply: null });
  });

  test("a thread id never becomes an option of the tool", async () => {
    expect((await ask("/api/agent/threads/--base-dir"))!.status).toBe(400);
    expect(calls).toEqual([]);
  });

  test("titles keep letters of every language, but nothing a shell reads", () => {
    expect(safeTitle('Größe %PATH% ^ "ändern" | more\n>x')).toBe("Größe PATH ändern more x");
  });
});

describe("MCP", () => {
  const rpc = async (method: string, params?: unknown) => (await (await post("/mcp", { jsonrpc: "2.0", id: 1, method, params }))!.json()).result;

  test("answers over HTTP", async () => {
    expect((await rpc("initialize", { protocolVersion: "2025-06-18" })).serverInfo.name).toBe("slate-layout");
    expect((await rpc("tools/list")).tools.map((tool: { name: string }) => tool.name)).toContain("editor_context");
    expect((await post("/mcp", { jsonrpc: "2.0", method: "notifications/initialized" }))!.status).toBe(202);
    expect((await ask("/mcp"))!.status).toBe(405);
  });

  test("saves an edit to the file and answers shortly", async () => {
    const path = join(root, "shop", "login.slate");
    const { content } = await rpc("tools/call", { name: "agent_task_done", arguments: { path, id: "0.0", save: true } });
    expect(content[0].text).toBe(`Removed the task from "Button" #0.0\nChanged lines:\n- 5:     task "Show a spinner"\nsaved ${path}`);
    expect(await Bun.file(path).text()).not.toContain("task");
    const { isError } = await rpc("tools/call", { name: "layout_place", arguments: { design: DESIGN, id: "0.0", x: 1, save: true } });
    expect(isError).toBe(true);
  });

  test("tells what is open, tagged and selected in the editor", async () => {
    expect(await describeEditor(root)).toContain("has not been opened");
    await post("/api/agent/context", { file: { project: "shop", path: "login.slate" }, isDirty: true, selection: ["0.0", "9", "x; y"], tags: [] }, "PUT");
    const told = await describeEditor(root);
    expect(told).toContain(join(root, "shop", "login.slate"));
    expect(told).toContain("Selected layers: @1 is #0.0");
    expect(told).toContain("not saved");
    expect(told).toContain("1 open task(s)");
    expect(told).toContain("- Layer: Login › Button");
    await writeEditorContext(root, { file: null, isDirty: false, selection: [], tags: [], updatedAt: new Date().toISOString() });
    expect(await describeEditor(root)).toContain("belongs to no project file");
  });

  test("lists projects with their open tasks", async () => {
    expect(await describeProjects(root)).toBe(`shop\n- ${join(root, "shop", "login.slate")}  (1 open task(s))`);
  });
});
