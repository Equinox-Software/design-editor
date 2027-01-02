import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LONGEST_ANSWER } from "../../mcp/answer-size.ts";
import { handleMessage } from "../../mcp/rpc.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createDoc, createNode, type DesignDoc } from "../../src/core/design/model.ts";

const samples = join(import.meta.dir, "../../samples");
/** What an agent reads about the tools before it does anything. */
const TOOL_LIST = 20_000;

interface Listed {
  name: string;
  inputSchema: { properties: Record<string, unknown>; required?: string[] };
  annotations: { readOnlyHint: boolean };
}
interface Answer {
  text: string;
  isError: boolean;
}

async function ask(method: string, params: object = {}): Promise<unknown> {
  const answer = (await handleMessage({ id: 1, method, params: { ...params } })) as { result: unknown };
  return answer.result;
}

async function call(name: string, args: object): Promise<Answer> {
  const { content, isError = false } = (await ask("tools/call", { name, arguments: args })) as { content: Array<{ text?: string }>; isError?: boolean };
  return { text: content.map(({ text = "" }) => text).join("\n"), isError };
}

test("the list of tools stays short", async () => {
  expect(JSON.stringify(await ask("tools/list")).length).toBeLessThanOrEqual(TOOL_LIST);
});

test("tools that read a sample answer in full", async () => {
  const { tools } = (await ask("tools/list")) as { tools: Listed[] };
  const readers = tools.filter(({ inputSchema, annotations }) => annotations.readOnlyHint && inputSchema.properties.design && !inputSchema.required?.length);
  expect(readers.length).toBeGreaterThan(8);
  for (const file of [...new Bun.Glob("*.slate").scanSync({ cwd: samples })].sort()) {
    const design = await Bun.file(join(samples, file)).text();
    for (const { name } of readers) {
      const { text } = await call(name, { design });
      expect([file, name, text.length <= LONGEST_ANSWER && !text.includes("… cut after")]).toEqual([file, name, true]);
    }
  }
});

describe("a design with 60 screens and 7,260 layers", () => {
  /** Rows of cards with text that is hard to read, so there is much to report too. */
  function largeDesign(): DesignDoc {
    const doc = createDoc("Large");
    doc.requirements = Array.from({ length: 300 }, (_, index) => ({ id: `R-${index + 1}`, title: `Requirement ${index + 1} of a large product` }));
    for (let screen = 0; screen < 60; screen++) {
      const cards = Array.from({ length: 24 }, (_, row) =>
        createNode("frame", {
          name: `Card ${row}`,
          x: 16,
          y: 16 + row * 80,
          w: 328,
          h: 72,
          link: { screen: `Screen ${(screen + row) % 60}` },
          task: "Check the wording",
          children: Array.from({ length: 4 }, (_unused, index) =>
            createNode("text", {
              name: `Text ${index}`,
              text: `Text ${index} of card ${row}`,
              x: 8,
              y: 4 + index * 16,
              w: 300,
              h: 16,
              fontSize: 9,
              textColor: "#BBBBBB",
            }),
          ),
        }),
      );
      doc.root.push(createNode("frame", { name: `Screen ${screen}`, x: screen * 420, y: 0, w: 360, h: 1960, children: cards }));
    }
    return doc;
  }
  const design = serializeDesign(largeDesign());

  /** What each tool needs besides the design. */
  const ARGUMENTS: Record<string, object> = {
    layout_node: { id: "0" },
    layout_place: { id: "0.1", x: 20 },
    layout_stack: { id: "0", direction: "column" },
    layout_fit: { width: 390, height: 844 },
    flow_link: { id: "0.1", screen: "Screen 3" },
    flow_screen: { id: "0", start: true },
    node_add: { type: "card", parent: "0" },
    node_update: { id: "0.0", name: "Renamed" },
    node_delete: { id: "0" },
    token_set: { name: "ink", value: "#111111" },
    component_create: { id: "0.0" },
    requirement_link: { id: "0.0", ref: "R-1" },
    requirement_add: { text: "One more" },
    agent_task_done: { id: "0.0" },
    render_png: { screen: "Screen 0" },
    code_export: { format: "react" },
  };
  /** Files, which are of no use in part: the answer says how to get them instead. */
  const FILES = ["flow_export", "mock_export", "i18n_export"];

  test("has a bearable answer from every tool", async () => {
    expect(design.match(/^ *(frame|text) .* \{$/gm)).toHaveLength(7_260);
    const { tools } = (await ask("tools/list")) as { tools: Listed[] };
    const failed: string[] = [];
    for (const { name, inputSchema } of tools.filter((tool) => tool.inputSchema.properties.design)) {
      const args = { design, ...ARGUMENTS[name] };
      expect(Object.keys(args)).toEqual(expect.arrayContaining(inputSchema.required ?? []));
      const { text, isError } = await call(name, args);
      expect([name, text.length <= LONGEST_ANSWER]).toEqual([name, true]);
      if (isError) failed.push(name);
    }
    expect(failed.sort()).toEqual([...FILES, "form_export"].sort());
    expect((await call("mock_export", { design })).text).toContain("Pass `screen` or `state`");
    expect((await call("form_export", { design })).text).toContain("no layer in the design is bound");
  }, 60_000);

  test("shows its screens first, and more of the part that is asked for", async () => {
    const all = await call("layout_compute", { design });
    expect(all.text).toContain("Only the upper layers of 7260 are listed.");
    expect(all.text).toContain("Screen 59 [frame] #59 360×1960 @ (24780, 0)  … 120 layers in it");
    const one = await call("layout_compute", { design, screen: "Screen 7" });
    expect(one.text).toContain("Text 3 [text] #7.23.3");
    expect(one.text).not.toContain("#8 ");
    expect((await call("layout_compute", { design, under: "7.2" })).text).not.toContain("#7.3");
    expect((await call("layout_compute", { design, screen: "Screen 7", under: "7.2", kind: "frame" })).text.match(/\[\w+\]/g)).toEqual(["[frame]"]);
    expect((await call("layout_compute", { design, kind: "text" })).text).toMatch(/^The first \d+ of 5760 text layers/);
    expect((await call("layout_compute", { design, screen: "Screen 70" })).text).toContain('no screen "Screen 70"');
  }, 60_000);

  test("has its findings counted by screen, and listed for one screen or kind", async () => {
    const all = await call("checks_run", { design });
    expect(all.text).toContain("- Screen 0: ");
    expect(all.text).toMatch(/^The first \d+ of \d+, errors first\. Ask for less with `screen`, `under` or `kind`\.$/m);
    const json = JSON.parse((await call("checks_run", { design, format: "json" })).text) as { screens: unknown[]; findings: unknown[]; errors: number };
    expect(json.screens.length).toBeGreaterThanOrEqual(60);
    expect(json.findings.length).toBeGreaterThan(20);
    const card = await call("checks_run", { design, under: "7.2" });
    expect(card.text.match(/\(7\.2\.\d\)/g)).toHaveLength(8);
    expect(card.text).not.toContain("By screen");
    const small = await call("checks_run", { design, screen: "Screen 7", kind: "Text" });
    expect(small.text).toStartWith("0 errors, 96 warnings\n");
    expect(JSON.parse((await call("checks_run", { design, under: "7.2", kind: "Text", format: "json" })).text)).toHaveLength(4);
  }, 60_000);
});

describe("a change", () => {
  const DESIGN = `name "Shop"

frame "Home" 0 0 320 480 {
  text "Title" 16 16 200 24 {
    color #111111
  }
  rect "Pay" 16 60 100 40
}
`.replace("100 40\n", "100 40 {\n  }\n");
  let folder = "";
  beforeAll(async () => void (folder = await mkdtemp(join(tmpdir(), "slate-change-"))));
  afterAll(() => rm(folder, { recursive: true, force: true }));

  test("answers with its lines and the problems it brought, without the design when that is a file", async () => {
    const path = join(folder, "shop.slate");
    await Bun.write(path, DESIGN);
    const preview = await call("node_update", { path, id: "0.0", textColor: "#EEEEEE" });
    expect(preview.text).toBe(`Updated "Title" #0.0: textColor
Changed lines:
- 5:     color #111111
+ 5:     color #EEEEEE
New problems (1 error, 0 warnings):
ERROR [Contrast] Home: "Title" has a contrast of 1.16:1, needs 4.5:1 (0.0)
  Fix: Use #727272 for readable text
Not saved: pass \`save: true\` to write it to the file.`);
    expect(await Bun.file(path).text()).toBe(DESIGN);

    await call("node_update", { path, id: "0.0", textColor: "#EEEEEE", save: true });
    const solved = await call("node_update", { path, id: "0.0", textColor: "#222222", save: true });
    expect(solved.text).toContain("Solved problems: 1 error, 0 warnings\nsaved ");
    expect(await Bun.file(path).text()).toContain("color #222222");
    expect((await call("node_update", { path, id: "0.0", textColor: "#222222" })).text).toContain("The design is the same as before.");
  });

  test("gives an inline design back changed", async () => {
    const { text } = await call("node_delete", { design: DESIGN, id: "0.1" });
    expect(text).toContain('- 7:   rect "Pay" 16 60 100 40 {\n- 8:   }\n');
    expect(text.slice(text.indexOf('name "Shop"'))).toBe(DESIGN.replace(/ {2}rect[^}]*\}\n/, ""));
  });
});
