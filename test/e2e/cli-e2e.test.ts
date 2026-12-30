import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { REPO_ROOT } from "./e2e-utils.ts";

setDefaultTimeout(30_000);

const SLATE = join(REPO_ROOT, "slate.ts");
let dir = "";
let design = "";
let broken = "";
let warn = "";

function cli(args: string[]): { code: number | null; stdout: string; stderr: string } {
  const result = Bun.spawnSync([process.execPath, SLATE, ...args], { windowsHide: true, env: process.env, cwd: dir, stdout: "pipe", stderr: "pipe" });
  return { code: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "slate-cli-e2e-"));
  design = join(dir, "app.slate");
  broken = join(dir, "broken.slate");
  warn = join(dir, "warn.slate");
  await writeFile(
    design,
    `name "App"\n\nframe "Home" 0 0 320 240 {\n  start\n  text "Title" 20 20 280 32 {\n    size 20 600\n    color #111111\n  }\n  frame "Button" 20 80 140 40 {\n    fill #3F57D4\n    link "Home"\n    text "Go" 10 10 80 20 {\n      color #FFFFFF\n    }\n  }\n}\n`,
  );
  await writeFile(broken, 'name "Broken"\n\nframe "Home" 0 0 100 100 {\n  stack diagonal gap 8 pad 8\n}\n');
  await writeFile(warn, 'name "Warn"\n\nframe "Home" 0 0 320 240 {\n  start\n  text "Tiny" 20 20 280 20 {\n    size 8 400\n    color #111111\n  }\n}\n');
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("slate CLI as a process", () => {
  test("help and version-safe error handling work from the shell", () => {
    const help = cli(["--help"]);
    expect(help.code).toBe(0);
    expect(help.stdout).toContain("slate fmt");
    expect(help.stdout).toContain("slate check");
    expect(help.stdout).toContain("slate render");
    const missing = cli(["check", "missing.slate"]);
    expect(missing.code).not.toBe(0);
    expect(missing.stderr).toContain("could not read");
  });

  test("fmt validates and formats files in place", async () => {
    const check = cli(["fmt", "app.slate", "--check"]);
    expect(check.code).toBe(0);
    const unformatted = join(dir, "messy.slate");
    await writeFile(unformatted, 'name "Messy"\n\n\n\nframe "Home" 0 0 100 100 {\n\n  fill #fff\n\n}\n');
    const checkMessy = cli(["fmt", "messy.slate", "--check"]);
    expect(checkMessy.code).toBe(1);
    const write = cli(["fmt", "messy.slate", "--write"]);
    expect(write.code).toBe(0);
    expect(await readFile(unformatted, "utf8")).toBe('name "Messy"\n\nframe "Home" 0 0 100 100 {\n  fill #fff\n}\n');
    expect(cli(["fmt", "messy.slate", "--check"]).code).toBe(0);
    const bad = cli(["fmt", "broken.slate", "--check"]);
    expect(bad.code).not.toBe(0);
    expect(bad.stderr).toContain("stack");
  });

  test("check reports findings, JSON and strict exit codes", () => {
    const clean = cli(["check", "app.slate", "--strict"]);
    expect(clean.code).toBe(0);
    expect(clean.stdout).toContain("No problems found");
    const warnRun = cli(["check", "warn.slate"]);
    expect(warnRun.code).toBe(0);
    expect(warnRun.stdout).toContain("warning");
    expect(warnRun.stdout).toContain("hard to read");
    const strict = cli(["check", "warn.slate", "--strict", "--json"]);
    expect(strict.code).toBe(1);
    const findings = JSON.parse(strict.stdout) as Array<{ kind: string; severity: string; nodeId: string }>;
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0]).toMatchObject({ kind: "Text", severity: "warning" });
    expect(findings[0].nodeId).toBeString();
    const brokenRun = cli(["check", "broken.slate"]);
    expect(brokenRun.code).toBe(1);
    expect(brokenRun.stderr).toContain("stack");
  });

  test("render writes a real PNG and can select a screen", async () => {
    const out = join(dir, "home.png");
    const result = cli(["render", "app.slate", "--screen", "Home", "--scale", "2", "-o", "home.png"]);
    expect(result.code).toBe(0);
    const png = await readFile(out);
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect(view.getUint32(16)).toBe(640);
    expect(view.getUint32(20)).toBe(480);
    const svg = cli(["render", "app.slate", "--svg", "--screen", "Home", "-o", "home.svg"]);
    expect(svg.code).toBe(0);
    const vector = await readFile(join(dir, "home.svg"), "utf8");
    expect(vector).toContain("<svg");
    expect(vector).toContain("Title");
    const missing = cli(["render", "app.slate", "--screen", "Nope"]);
    expect(missing.code).not.toBe(0);
    expect(missing.stderr).toContain("no screen");
  });

  test("flow export writes Mermaid and JSON", () => {
    const mermaid = cli(["flow", "export", "app.slate", "--format", "mermaid"]);
    expect(mermaid.code).toBe(0);
    expect(mermaid.stdout).toContain("flowchart");
    expect(mermaid.stdout).toContain("Home");
    const json = cli(["flow", "export", "app.slate", "--format", "json"]);
    expect(json.code).toBe(0);
    const flow = JSON.parse(json.stdout) as { screens: Array<{ id: string; start?: boolean }> };
    expect(flow.screens).toEqual([expect.objectContaining({ id: "Home", start: true })] as never);
    expect(cli(["flow", "export", "app.slate", "--format", "dot"]).code).not.toBe(0);
  });

  test("convert moves between JSONForms and .slate with messages", async () => {
    const ui = join(dir, "form.ui.json");
    const data = join(dir, "form.schema.json");
    const messages = join(dir, "messages.json");
    await writeFile(ui, JSON.stringify({ type: "VerticalLayout", elements: [{ type: "Control", scope: "#/properties/name", label: "Name" }] }));
    await writeFile(data, JSON.stringify({ type: "object", properties: { name: { type: "string" } }, required: ["name"] }));
    await writeFile(messages, JSON.stringify({ "form.name": "Your name" }));
    const imported = cli(["convert", "form.ui.json", "--data", "form.schema.json", "--messages", "messages.json", "-o", "form.slate"]);
    expect(imported.code).toBe(0);
    const slate = await readFile(join(dir, "form.slate"), "utf8");
    expect(slate).toContain("jf ");
    expect(slate).toContain("Name");
    const exported = cli(["convert", "form.slate", "--to", "jsonforms"]);
    expect(exported.code).toBe(0);
    const bundle = JSON.parse(exported.stdout) as { uiSchema: { elements: unknown[] }; dataSchema: { properties: Record<string, unknown> } };
    expect(bundle.uiSchema.elements.length).toBeGreaterThan(0);
    expect(bundle.dataSchema.properties.name).toBeDefined();
    const props = cli(["convert", "messages.json", "--to", "properties", "-o", "messages.properties"]);
    expect(props.code).toBe(0);
    expect(await readFile(join(dir, "messages.properties"), "utf8")).toContain("form.name=Your name");
  });
});
