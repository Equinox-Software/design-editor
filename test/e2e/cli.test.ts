import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { runTool, toolNamed } from "../../mcp/tools.ts";
import { runCli } from "../../cli/cli.ts";

const ICONS = `frame "Bar" 0 0 80 24 {
  icon "Home" 0 0 24 24 {
    icon iconify ic baseline-home
  }
  icon "Own" 40 0 24 24 {
    icon iconify nowhere home
  }
}
`;

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function workspace(): {
  dir: string;
  write: (name: string, content: string) => void;
  read: (name: string) => string;
  io: { cwd: string; out: (data: string | Uint8Array) => void; err: (text: string) => void };
  stdout: () => string;
  stderr: () => string;
  binary: Uint8Array[];
} {
  const dir = mkdtempSync(join(tmpdir(), "slate-cli-"));
  dirs.push(dir);
  const out: string[] = [];
  const err: string[] = [];
  const binary: Uint8Array[] = [];
  return {
    dir,
    write: (name, content) => writeFileSync(join(dir, name), content),
    read: (name) => readFileSync(join(dir, name), "utf8"),
    io: {
      cwd: dir,
      out: (data) => {
        if (typeof data === "string") out.push(data);
        else binary.push(data);
      },
      err: (text) => err.push(text),
    },
    stdout: () => out.join(""),
    stderr: () => err.join(""),
    binary,
  };
}

function pngSize(bytes: Uint8Array): [number, number] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return [view.getUint32(16), view.getUint32(20)];
}

const CLEAN = `name "Clean"

frame "Home" 0 0 390 844 {
  fill #FFFFFF
  rect "Button" 24 24 140 44 {
    fill #1F3BBF
    radius 10
    text "Label" 0 12 140 20 {
      text "Continue"
      size 15 600
      color #FFFFFF
      align center
    }
  }
}
`;

const LOW_CONTRAST = `name "Low"

frame "Home" 0 0 390 844 {
  fill #000000
  text "Text" 24 24 180 24 {
    text "Hard to read"
    color #111111
    size 16
  }
}
`;

const WARNING_ONLY = `name "Warning"

frame "Home" 0 0 390 844 {
  fill #FFFFFF
  rect "Dot" 24 24 12 12 {
    fill #4F6BF0
    link "Home"
  }
}
`;

const FLOW = `name "Flow"

frame "Login" 0 0 320 480 {
  start
  frame "Sign in" 20 100 200 44 {
    link "Home"
  }
}

frame "Home" 360 0 320 480 {
  frame "Back" 20 100 200 44 {
    link "Login" state "error"
  }
}

frame "Login error" 720 0 320 480 {
  screen "Login"
  state "error"
}
`;

const UI = {
  type: "HorizontalLayout",
  elements: [{ type: "Control", scope: "#/properties/query" }],
};
const DATA = { type: "object", properties: { query: { type: "string", title: "Search" } } };

describe("slate CLI", () => {
  test("help lists the commands", async () => {
    const ws = workspace();
    const code = await runCli(["--help"], ws.io);
    expect(code).toBe(0);
    for (const command of ["fmt", "check", "render", "export", "flow export", "requirements", "diff", "convert"]) expect(ws.stdout()).toContain(command);
  });

  test("check ends with the number of findings in all files", async () => {
    const ws = workspace();
    ws.write("low.slate", LOW_CONTRAST);
    ws.write("warning.slate", WARNING_ONLY);
    ws.write("clean.slate", CLEAN);
    expect(await runCli(["check", "clean.slate", "warning.slate"], ws.io)).toBe(0);
    expect(ws.stdout()).toStartWith("clean.slate\nNo problems found.\nwarning.slate\nWARNING [");
    expect(ws.stdout()).toMatch(/\n\n0 errors, \d+ warnings? in 2 files\n$/);
    expect(await runCli(["check", "low.slate"], ws.io)).toBe(1);
    expect(ws.stdout()).toEndWith("\n\n1 error, 0 warnings\n");
  });

  test("requirements lists what is designed like the tool for agents, and can fail while something is open", async () => {
    const ws = workspace();
    const design = (more = ""): string => `name "Shop"

requirement "R-1" title "Pay by card" under "Checkout"
requirement "R-2" title "Leave a review"

frame "Cart" 0 0 320 480 {
  tracks "R-1"
${more}}
`;
    ws.write("shop.slate", design());
    expect(await runCli(["requirements", "shop.slate"], ws.io)).toBe(0);
    const { text } = await runTool(toolNamed("requirements_list")!, { path: join(ws.dir, "shop.slate") });
    expect(ws.stdout()).toBe(`${text}\n`);
    expect(text).toContain("1 of 2 requirements are designed.");
    expect(text).toContain("- R-1: Pay by card -> #0 Cart");
    expect(await runCli(["requirements", "shop.slate", "--fail-open"], ws.io)).toBe(1);

    const json = workspace();
    json.write("shop.slate", design('  rect "Stars" 10 10 80 40 {\n    tracks "R-2"\n  }\n'));
    expect(await runCli(["requirements", "shop.slate", "--json", "--fail-open"], json.io)).toBe(0);
    expect(JSON.parse(json.stdout())).toMatchObject({
      designed: 2,
      total: 2,
      groups: [{ title: "Checkout", items: [{ ref: "R-1", places: [{ id: "0" }] }] }, { items: [{ ref: "R-2", places: [{ name: "Cart › Stars" }] }] }],
    });
    expect(await runCli(["requirements"], json.io)).toBe(1);
  });

  test("fmt formats to stdout, writes in place and supports --check", async () => {
    const ws = workspace();
    const ugly = 'name "Format"\n\n\nframe "Home" 0 0 390 844 {\n fill #FFFFFF\n}\n';
    ws.write("ui.slate", ugly);
    const canonical = serializeDesign(parseDesign(ugly));

    const check = await runCli(["fmt", "ui.slate", "--check"], ws.io);
    expect(check).toBe(1);
    expect(ws.stderr()).toContain("ui.slate is not formatted");

    const printed = await runCli(["fmt", "ui.slate"], ws.io);
    expect(printed).toBe(0);
    expect(ws.stdout()).toBe(canonical);

    const wrote = await runCli(["fmt", "ui.slate", "--write"], ws.io);
    expect(wrote).toBe(0);
    expect(ws.read("ui.slate")).toBe(canonical);
    expect(await runCli(["fmt", "ui.slate", "--check"], ws.io)).toBe(0);
  });

  test("fmt keeps unknown lines and says where they are", async () => {
    const ws = workspace();
    const text = serializeDesign(parseDesign(CLEAN)).replace("    radius 10\n", "    raduis 10\n");
    ws.write("ui.slate", text);
    expect(await runCli(["fmt", "ui.slate", "--check"], ws.io)).toBe(0);
    expect(ws.stderr()).toBe('ui.slate: line 6 in "Button" has no effect: "raduis" is no property - did you mean "radius"?\n');
    expect(await runCli(["fmt", "ui.slate"], ws.io)).toBe(0);
    expect(ws.stdout()).toBe(text);
    const check = workspace();
    check.write("ui.slate", text);
    expect(await runCli(["check", "ui.slate", "--strict"], check.io)).toBe(1);
    expect(check.stdout()).toContain('"Button", line 6 has no effect');
  });

  test("fmt keeps what copies change about a component of another file", async () => {
    const ws = workspace();
    ws.write("kit.slate", 'name "Kit"\n\nframe "Card" 0 0 200 80 {\n  master "Card"\n  text "Title" 0 0 200 32 {\n  }\n}\n');
    const text =
      'name "Home"\n\nuse "kit.slate"\n\nframe "Home" 0 0 390 844 {\n  frame "Card" 0 0 200 80 {\n    instance "Card"\n    set "Title" text "New"\n  }\n}\n';
    ws.write("home.slate", text);
    expect(await runCli(["fmt", "home.slate"], ws.io)).toBe(0);
    expect([ws.stdout(), ws.stderr()]).toEqual([text, ""]);
  });

  test("check exits according to errors, warnings and --strict", async () => {
    const ws = workspace();
    ws.write("clean.slate", CLEAN);
    ws.write("low.slate", LOW_CONTRAST);
    ws.write("warning.slate", WARNING_ONLY);

    expect(await runCli(["check", "clean.slate"], ws.io)).toBe(0);
    expect(ws.stdout()).toContain("0 errors, 0 warnings");
    expect(ws.stdout()).toContain("No problems found.");

    const failed = workspace();
    failed.write("low.slate", LOW_CONTRAST);
    expect(await runCli(["check", "low.slate"], failed.io)).toBe(1);
    expect(failed.stdout()).toMatch(/ERROR \[Contrast\]/);

    const warning = workspace();
    warning.write("warning.slate", WARNING_ONLY);
    expect(await runCli(["check", "warning.slate"], warning.io)).toBe(0);
    expect(warning.stdout()).toMatch(/WARNING \[Targets\]/);
    expect(await runCli(["check", "warning.slate", "--strict"], warning.io)).toBe(1);

    const json = workspace();
    json.write("low.slate", LOW_CONTRAST);
    expect(await runCli(["check", "low.slate", "--json"], json.io)).toBe(1);
    const findings = JSON.parse(json.stdout()) as Array<{ kind: string; severity: string }>;
    expect(findings.some((finding) => finding.kind === "Contrast" && finding.severity === "error")).toBe(true);
  });

  test("render writes a PNG screen/state with the requested size and scale", async () => {
    const ws = workspace();
    ws.write("clean.slate", CLEAN);
    const code = await runCli(["render", "clean.slate", "--screen", "Home", "--out", "home.png"], ws.io);
    expect(code).toBe(0);
    expect(ws.stdout()).toContain('Rendered screen "Home"');
    const bytes = readFileSync(join(ws.dir, "home.png"));
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(pngSize(bytes)).toEqual([390, 844]);

    const scaled = await runCli(["render", "clean.slate", "--screen", "Home", "--state", "default", "--scale", "2", "--out", "-"], ws.io);
    expect(scaled).toBe(0);
    expect(ws.binary).toHaveLength(1);
    expect(pngSize(ws.binary[0])).toEqual([780, 1688]);

    const svg = workspace();
    svg.write("clean.slate", CLEAN);
    expect(await runCli(["render", "clean.slate", "--screen", "Home", "--svg"], svg.io)).toBe(0);
    expect(svg.read("Clean-Home.svg")).toStartWith("<svg ");
    svg.write("icons.slate", ICONS);
    expect(await runCli(["render", "icons.slate", "--svg", "--out", "-"], svg.io)).toBe(0);
    expect(svg.stdout()).toContain("<path");
    expect(svg.stderr()).toBe("Left out icons that do not come with Slate: nowhere:home\n");
  });

  test("render draws icons into a PNG and names those it does not have", async () => {
    const ws = workspace();
    ws.write("icons.slate", ICONS);
    ws.write("missing.slate", ICONS.replace("ic baseline-home", "nowhere house"));
    expect(await runCli(["render", "icons.slate", "--out", "-"], ws.io)).toBe(0);
    expect(ws.stderr()).toBe("Drew placeholders for icons that do not come with Slate: nowhere:home\n");
    expect(await runCli(["render", "missing.slate", "--out", "-"], ws.io)).toBe(0);
    expect(pngSize(ws.binary[0])).toEqual([80, 24]);
    expect(Buffer.compare(ws.binary[0], ws.binary[1])).not.toBe(0);
  });

  test("flow export writes mermaid or json", async () => {
    const ws = workspace();
    ws.write("flow.slate", FLOW);
    expect(await runCli(["flow", "export", "flow.slate"], ws.io)).toBe(0);
    expect(ws.stdout()).toStartWith("flowchart LR");

    const json = workspace();
    json.write("flow.slate", FLOW);
    expect(await runCli(["flow", "export", "flow.slate", "--format", "json", "--out", "flow.json"], json.io)).toBe(0);
    const report = JSON.parse(json.read("flow.json")) as { screens: unknown[]; links: unknown[]; start: string };
    expect(report.screens).toHaveLength(2);
    expect(report.links).toHaveLength(2);
    expect(report.start).toBe("Login");

    const mermaid = workspace();
    mermaid.write("flow.slate", FLOW);
    expect(await runCli(["flow", "export", "flow.slate", "--out", "flow.mmd"], mermaid.io)).toBe(0);
    expect(mermaid.read("flow.mmd")).toStartWith("flowchart LR");
  });

  test("convert imports JSONForms to .slate and exports the bundle back", async () => {
    const ws = workspace();
    ws.write("form.ui.json", JSON.stringify(UI));
    ws.write("form.data.json", JSON.stringify(DATA));
    const imported = await runCli(["convert", "form.ui.json", "--data", "form.data.json", "--name", "Search", "--out", "form.slate"], ws.io);
    expect(imported).toBe(0);
    const source = ws.read("form.slate");
    const doc = parseDesign(source);
    expect(doc.name).toBe("Search");
    expect(doc.jsonforms?.dataSchema).toEqual(DATA);
    expect(source).toContain("jf ");

    const exported = await runCli(["convert", "form.slate", "--to", "jsonforms"], ws.io);
    expect(exported).toBe(0);
    const bundle = JSON.parse(ws.stdout()) as { uiSchema: unknown; dataSchema: unknown };
    expect(bundle.uiSchema).toEqual(UI);
    expect(bundle.dataSchema).toEqual(DATA);

    const ui = workspace();
    ui.write("form.ui.json", JSON.stringify(UI));
    await runCli(["convert", "form.ui.json"], ui.io);
    expect(parseDesign(ui.stdout()).root.length).toBeGreaterThan(0);
  });

  test("convert handles bundles with messages and message catalogs", async () => {
    const ws = workspace();
    ws.write("bundle.json", JSON.stringify({ uiSchema: UI, dataSchema: DATA, messages: { "plant.name": "Plant name", ok: "OK" } }));
    expect(await runCli(["convert", "bundle.json", "--out", "form.slate"], ws.io)).toBe(0);
    const doc = parseDesign(ws.read("form.slate"));
    expect(doc.jsonforms?.messages).toEqual({ "plant.name": "Plant name", ok: "OK" });

    const props = await runCli(["convert", "form.slate", "--to", "messages-properties"], ws.io);
    expect(props).toBe(0);
    expect(ws.stdout()).toContain("plant.name=Plant name");
    expect(ws.stdout()).toContain("ok=OK");

    const json = workspace();
    json.write("messages.json", JSON.stringify({ "plant.name": "Plant name", ok: "OK" }));
    expect(await runCli(["convert", "messages.json", "--to", "properties", "--out", "messages.properties"], json.io)).toBe(0);
    expect(json.read("messages.properties")).toContain("plant.name=Plant name");
    const back = workspace();
    back.write("messages.properties", json.read("messages.properties"));
    expect(await runCli(["convert", "messages.properties", "--to", "json"], back.io)).toBe(0);
    expect(JSON.parse(back.stdout())).toEqual({ ok: "OK", "plant.name": "Plant name" });
  });

  test("export writes a theme or a screen as code", async () => {
    const ws = workspace();
    ws.write("clean.slate", CLEAN);
    expect(await runCli(["export", "clean.slate", "--as", "css"], ws.io)).toBe(0);
    expect(ws.stdout()).toContain(":root {");
    expect(await runCli(["export", "clean.slate", "--as", "react", "--screen", "Home", "--out", "home.tsx"], ws.io)).toBe(0);
    expect(ws.read("home.tsx")).toContain("export function Home(");
    expect(await runCli(["export", "clean.slate", "--as", "vue"], ws.io)).toBe(1);
    expect(ws.stderr()).toContain("--as must be one of css, json");
  });

  test("errors exit non-zero with a readable message", async () => {
    const ws = workspace();
    expect(await runCli(["check", "missing.slate"], ws.io)).toBe(1);
    expect(ws.stderr()).toContain("could not read");
    const unknown = workspace();
    expect(await runCli(["bogus"], unknown.io)).toBe(1);
    expect(unknown.stderr()).toContain("unknown command");
  });
});
