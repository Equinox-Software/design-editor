import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { installTool as installFromPage } from "../../src/api/tools.ts";
import type { ToolId, ToolInfo } from "../../src/shared/tools.ts";
import { createToolsHandler } from "../../server/tools-server.ts";
import { extendSearchPath, toolsFolder } from "../../workspace/tools/find.ts";
import { installDownload, recipeFor } from "../../workspace/tools/install.ts";
import type { ToolBox } from "../../workspace/tools/tool-box.ts";

const URL_OF_TOOLS = "http://localhost:4780/api/tools";
const HERE = { address: "127.0.0.1" };
let dir = "";

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "slate-tools-test-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("installing programs", () => {
  const sha256 = (data: Uint8Array): string => new Bun.CryptoHasher("sha256").update(data).digest("hex");
  const archiveOf = (files: Record<string, string>): Promise<Uint8Array> => new Bun.Archive(files, { compress: "gzip" }).bytes();
  const serving = (data: Uint8Array): typeof fetch => (async () => new Response(data as Uint8Array<ArrayBuffer>)) as unknown as typeof fetch;

  test("puts the program of an archive into the folder", async () => {
    const data = await archiveOf({ tectonic: "a program" });
    await installDownload({ url: "https://example.com/tectonic.tar.gz", sha256: sha256(data) }, join(dir, "tools"), serving(data));
    expect(await readdir(join(dir, "tools"))).toEqual(["tectonic"]);
    expect(await Bun.file(join(dir, "tools", "tectonic")).text()).toBe("a program");
  });

  test("keeps nothing of a file with another checksum", async () => {
    const data = await archiveOf({ tectonic: "something else" });
    const download = { url: "https://example.com/tectonic.tar.gz", sha256: sha256(new Uint8Array([1])) };
    await expect(installDownload(download, join(dir, "tools"), serving(data))).rejects.toThrow("not the expected file");
    expect(await readdir(dir)).toEqual([]);
  });

  test("LaTeX can be installed on every system Slate is built for", () => {
    for (const [platform, arch] of [
      ["win32", "x64"],
      ["win32", "arm64"],
      ["darwin", "arm64"],
      ["darwin", "x64"],
      ["linux", "x64"],
      ["linux", "arm64"],
    ]) {
      const recipe = recipeFor("latex", { platform, arch, env: {} });
      expect(recipe?.kind).toBe("download");
    }
    expect(recipeFor("latex", { platform: "freebsd", arch: "x64", env: {} })).toBeNull();
  });

  test("Git is only offered where something can install it", () => {
    for (const platform of ["win32", "darwin", "linux"]) expect(recipeFor("git", { platform, arch: "x64", env: { PATH: dir, DISPLAY: ":0" } })).toBeNull();
  });

  test("programs in Slate's own folder are found, once it is there", async () => {
    const env = { PATH: "/usr/bin", SLATE_TOOLS: join(dir, "tools") };
    const machine = { platform: "linux", arch: "x64", env };
    extendSearchPath(machine);
    expect(env.PATH).toBe("/usr/bin");
    await Bun.write(join(toolsFolder(env), "tectonic"), "");
    extendSearchPath(machine);
    extendSearchPath(machine);
    expect(env.PATH).toBe(["/usr/bin", join(dir, "tools")].join(delimiter));
  });
});

describe("tools API", () => {
  function setup(install: (id: ToolId) => Promise<void>) {
    const installed = new Set<ToolId>(["git"]);
    const box: ToolBox = {
      find: (id) => (installed.has(id) ? `/bin/${id}` : null),
      offer: (id) => `Installs ${id}`,
      async install(id) {
        await install(id);
        installed.add(id);
      },
    };
    const handle = createToolsHandler(box);
    const request = (async (_path: string, init?: RequestInit) => (await handle(new Request(URL_OF_TOOLS, init), HERE))!) as unknown as typeof fetch;
    const latex = async (): Promise<ToolInfo> =>
      ((await (await request("/api/tools")).json()) as { tools: ToolInfo[] }).tools.find(({ id }) => id === "latex")!;
    const askFor = (tool: string) => request("/api/tools", { method: "POST", body: JSON.stringify({ tool }) });
    return { handle, request, latex, askFor };
  }

  test("starts an installation once and tells when it is done", async () => {
    let starts = 0;
    const work = Promise.withResolvers<void>();
    const { latex, askFor } = setup(() => {
      starts += 1;
      return work.promise;
    });
    expect((await latex()).state).toBe("missing");
    await askFor("latex");
    await askFor("latex");
    await askFor("git");
    expect((await latex()).state).toBe("installing");
    expect(starts).toBe(1);
    work.resolve();
    await Bun.sleep(0);
    expect((await latex()).state).toBe("ready");
  });

  test("the page waits for the end and hears why it failed", async () => {
    const failing = setup(async () => {
      await Bun.sleep(5);
      throw new Error("no network");
    });
    expect(await installFromPage("latex", failing.request, 1)).toBe("no network");
    const working = setup(() => Bun.sleep(5));
    expect(await installFromPage("latex", working.request, 1)).toBeNull();
  });

  test("only answers this machine and its own page, and only known programs", async () => {
    let starts = 0;
    const { handle, askFor } = setup(async () => void (starts += 1));
    const post = (headers = {}) => new Request(URL_OF_TOOLS, { method: "POST", headers, body: '{"tool":"latex"}' });
    expect((await handle(post(), { address: "192.168.1.20" }))?.status).toBe(403);
    expect((await handle(post({ origin: "https://evil.example" }), HERE))?.status).toBe(403);
    expect((await askFor("rm")).status).toBe(400);
    expect(starts).toBe(0);
    expect(await handle(new Request("http://localhost:4780/api/other"), HERE)).toBeNull();
  });
});
