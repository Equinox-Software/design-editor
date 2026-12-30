import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, sep } from "node:path";
import { claudeInfo } from "../../workspace/agents/claude.ts";
import { signInFile } from "../../workspace/atlassian/sign-in.ts";
import { expandHome, projectsRoot, sharedProjectsRoot } from "../../workspace/paths.ts";
import { toolsFolder } from "../../workspace/tools/find.ts";

setDefaultTimeout(60_000);

const PRINT_HOME = "console.log(require('node:os').homedir())";

describe("the home of the tests", () => {
  test("holds everything Slate keeps for a person", () => {
    expect(homedir()).toContain("slate-test-home-");
    for (const path of [projectsRoot(), sharedProjectsRoot(), toolsFolder(), signInFile(), expandHome("~/x")]) expect(path).toStartWith(homedir() + sep);
  });

  test("holds the settings of Claude Code", async () => {
    const slate = { command: "bun", args: ["slate-layout.ts"] };
    const settings = Bun.file(join(homedir(), ".claude.json"));
    await settings.write(JSON.stringify({ mcpServers: { "slate-layout": slate } }));
    expect((await claudeInfo({ slate, binary: null, run: async () => ({ code: 0, output: "" }) })).slate).toBe("ready");
    await settings.delete();
  });

  test("is the one of started programs, and others are refused", () => {
    const command = [process.execPath, "-e", PRINT_HOME];
    const options = { stdout: "pipe", windowsHide: true } as const;
    expect(
      Bun.spawnSync(command, { ...options, env: process.env })
        .stdout.toString()
        .trim(),
    ).toBe(homedir());
    expect(() => Bun.spawnSync(command, options)).toThrow("pass on `env: process.env`");
    expect(() => Bun.spawn(command, { ...options, env: { ...process.env, USERPROFILE: tmpdir() } })).toThrow("home of the person");
  });
});

describe("a suite that writes to the home", () => {
  let folder = "";
  let person = "";
  beforeAll(async () => {
    folder = await mkdtemp(join(homedir(), "guard-"));
    person = join(folder, "person");
    await mkdir(person);
  });
  afterAll(() => rm(folder, { recursive: true, force: true }));

  test("leaves the one of the person alone, and fails when a program would not", async () => {
    const suite = join(folder, "careless.test.ts");
    await Bun.write(
      suite,
      `import { expect, test } from "bun:test";
import { homedir } from "node:os";
import { join } from "node:path";
test("writes itself", async () => {
  for (const path of [homedir(), process.env.HOME!, process.env.USERPROFILE!, process.env.SLATE_PROJECTS!]) await Bun.write(join(path, ".claude.json"), "{}");
  expect(homedir()).toContain("slate-test-home-");
});
test("starts a program that writes", () => {
  Bun.spawnSync([process.execPath, "-e", "require('node:fs').writeFileSync(require('node:os').homedir() + '/.claude.json', '{}')"]);
  expect(true).toBe(true);
});
`,
    );
    const run = Bun.spawn([process.execPath, "test", suite], {
      cwd: join(import.meta.dir, "../.."),
      env: { ...process.env, HOME: person, USERPROFILE: person, SLATE_PROJECTS: join(person, "projects"), CLAUDE_CONFIG_DIR: person },
      stdout: "ignore",
      stderr: "pipe",
      windowsHide: true,
    });
    const output = await new Response(run.stderr).text();
    expect(await run.exited).not.toBe(0);
    expect(output).toMatch(/^ 1 pass$/m);
    expect(output).toContain("(fail) starts a program that writes");
    // Bun itself keeps a cache there.
    expect((await readdir(person)).filter((name) => name !== ".bun")).toEqual([]);
  });
});
