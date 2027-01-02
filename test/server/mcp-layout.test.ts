import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assignPathIds, loadDesign } from "../../mcp/design-source.ts";
import { runTool, toolNamed } from "../../mcp/tools.ts";
import { checkDesign, fitDocument, placeNode, stackFrame } from "../../mcp/layout.ts";
import { describeNode, formatTree } from "../../mcp/describe.ts";
import { exportFlow, flowOverview, linkLayer, setScreen } from "../../mcp/flow.ts";
import { exportMockImage } from "../../mcp/outputs.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import type { DesignDoc } from "../../src/core/design/model.ts";

const call = async (name: string, args: Record<string, unknown>): Promise<string> => (await runTool(toolNamed(name)!, args)).text;

const script = join(import.meta.dir, "../..", "mcp", "slate-layout.ts");

const DESIGN = `name "test"

token accent #ff8800

frame "Card" 10 20 200 120 {
  fill #ffffff
  text "Title" 16 16 120 24 {
    size 16 600
    color #111111
  }
  rect "Badge" 160 8 30 30 {
    fill @accent
  }
}
`;

const SEARCH_DATA = {
  type: "object",
  properties: {
    query: { type: "string", title: "Search" },
    city: { type: "string", title: "City", enum: ["Lindau", "Konstanz"] },
  },
};

const SEARCH_UI = {
  type: "HorizontalLayout",
  elements: [
    { type: "Control", scope: "#/properties/query" },
    { type: "Control", scope: "#/properties/city" },
  ],
};

const BROKEN = `name "broken"

frame "Box" 0 0 100 100 {
  rect "Spill" 150 0 50 50 {
  }
  rect "Token" 10 10 20 20 {
    fill @nope
  }
  rect "Zero" 0 0 0 0 {
  }
}
`;

const FLOW = `name "flow"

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

// ------------------------------------------------------ over the MCP protocol

interface JsonRpc {
  id?: unknown;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

describe("slate-layout MCP", () => {
  let proc: ReturnType<typeof Bun.spawn>;
  let reader: { read(): Promise<{ value?: Uint8Array; done: boolean }> };
  let buffer = "";
  let nextId = 1;

  const send = (message: unknown): void => {
    (proc.stdin as { write: (data: string) => void }).write(`${JSON.stringify(message)}\n`);
  };

  const next = async (): Promise<JsonRpc> => {
    const decoder = new TextDecoder();
    for (;;) {
      const newline = buffer.indexOf("\n");
      if (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        return JSON.parse(line) as JsonRpc;
      }
      const { value, done } = await reader.read();
      if (done) throw new Error("MCP server closed stdout");
      buffer += decoder.decode(value);
    }
  };

  const callToolContent = async (name: string, args: Record<string, unknown>): Promise<{ content: Array<Record<string, unknown>>; isError: boolean }> => {
    const id = nextId++;
    send({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
    const response = await next();
    return { content: (response.result?.content ?? []) as Array<Record<string, unknown>>, isError: response.result?.isError === true };
  };

  /** Calls a tool and returns its text (or the isError flag with the text). */
  const callTool = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> => {
    const { content, isError } = await callToolContent(name, args);
    return { text: String(content[0]?.text ?? ""), isError };
  };

  beforeAll(() => {
    proc = Bun.spawn(["bun", script], { env: process.env, stdin: "pipe", stdout: "pipe", stderr: "pipe", windowsHide: true });
    reader = (proc.stdout as ReadableStream<Uint8Array>).getReader();
  });

  afterAll(async () => {
    (proc.stdin as { end: () => void }).end();
    await proc.exited;
  });

  test("initialize reports the server identity", async () => {
    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } },
    });
    const response = await next();
    expect(response.result?.serverInfo).toEqual({ name: "slate-layout", title: "Slate", version: "1.2.0" });
    expect(response.result?.capabilities).toEqual({ tools: {} });
  });

  test("speaks the version it is asked for, or its newest", async () => {
    for (const [asked, answered] of [
      ["2024-11-05", "2024-11-05"],
      ["1999-01-01", "2025-11-25"],
    ]) {
      send({ jsonrpc: "2.0", id: nextId++, method: "initialize", params: { protocolVersion: asked } });
      expect((await next()).result?.protocolVersion).toBe(answered);
    }
  });

  test("tools/list exposes the layout tools", async () => {
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const response = await next();
    const tools = response.result?.tools as Array<{ name: string; inputSchema: { required?: string[] } }>;
    expect(tools.map((tool) => tool.name)).toEqual([
      "editor_context",
      "design_list",
      "layout_compute",
      "layout_node",
      "layout_check",
      "layout_place",
      "layout_stack",
      "layout_fit",
      "form_import",
      "form_export",
      "form_check",
      "flow_overview",
      "flow_link",
      "flow_screen",
      "flow_export",
      "mock_export",
      "node_add",
      "node_update",
      "node_delete",
      "token_set",
      "component_create",
      "design_review",
      "checks_run",
      "render_png",
      "i18n_export",
      "code_export",
      "requirements_list",
      "requirement_link",
      "requirement_add",
      "agent_tasks",
      "agent_task_done",
    ]);
    expect(tools.find((tool) => tool.name === "layout_place")?.inputSchema.required).toEqual(["id"]);
  });

  test("layout_compute resolves nested world coordinates", async () => {
    const { text, isError } = await callTool("layout_compute", { design: DESIGN });
    expect(isError).toBe(false);
    expect(text).toContain("Card [frame]");
    expect(text).toContain("200×120 @ (10, 20)");
    expect(text).toContain("Title [text]");
    expect(text).toContain("120×24 @ (26, 36)"); // 10+16, 20+16
    expect(text).toMatch(/Design "test": 3 nodes/);
  });

  test("layout_stack restacks a frame and the layout follows", async () => {
    const computed = await callTool("layout_compute", { design: DESIGN });
    const cardId = computed.text.match(/Card \[frame\] #([\w.]+)/)![1];

    const stacked = await callTool("layout_stack", { design: DESIGN, id: cardId, direction: "row", gap: 8, pad: 8 });
    expect(stacked.isError).toBe(false);
    expect(stacked.text).toContain("stacks row (gap 8, pad 8)");
    expect(stacked.text).toContain("stack row gap 8 pad 8");

    // Recompute on the returned design: the title starts at pad, pad.
    const design = stacked.text.slice(stacked.text.indexOf('name "test"'));
    const after = await callTool("layout_compute", { design });
    expect(after.text).toContain("120×24 @ (18, 28)"); // frame (10,20) + pad (8,8)
  });

  test("layout_place moves a node and returns the updated design", async () => {
    const computed = await callTool("layout_compute", { design: DESIGN });
    const badgeId = computed.text.match(/Badge \[rect\] #([\w.]+)/)![1];

    const placed = await callTool("layout_place", { design: DESIGN, id: badgeId, x: 5, y: 7, width: 40, height: 40 });
    expect(placed.isError).toBe(false);
    expect(placed.text).toMatch(/rect "Badge" 5 7 40 40/);
    expect(placed.text).toContain("Badge is now 40×40 @ (15, 27)"); // frame (10,20) + local (5,7)
  });

  test("layout_check reports overflow, unknown tokens and empty sizes", async () => {
    const { text } = await callTool("layout_check", { design: BROKEN });
    expect(text).toMatch(/PROBLEM .*Spill.*overflows its frame Box/);
    expect(text).toMatch(/PROBLEM .*unknown token @nope/);
    expect(text).toMatch(/PROBLEM .*Zero.*empty size/);
  });

  test("answers name lines that have no effect", async () => {
    const design = DESIGN.replace("fill @accent", "fil @accent");
    const expected = 'line 12 in "Badge" has no effect: "fil" is no property - did you mean "fill"?';
    expect((await callTool("layout_check", { design })).text).toContain(expected);
    expect((await callTool("checks_run", { design })).text).toContain('"Badge", line 12 has no effect');
    const placed = await callTool("layout_place", { design, id: "0.1", x: 5 });
    expect(placed.text).toContain(expected);
    expect(placed.text).toContain("fil @accent");
  });

  test("form_import turns a ui schema into a design", async () => {
    const { text, isError } = await callTool("form_import", { uiSchema: SEARCH_UI, dataSchema: SEARCH_DATA });
    expect(isError).toBe(false);
    expect(text).toContain("imported 3 element(s), 2 control(s)");
    expect(text).toContain("no issues");
    expect(text).toContain("jf-data {");
    expect(text).toContain('jf {"type":"Control","scope":"#/properties/query"');
  });

  test("form_export reads the design back to the ui schema", async () => {
    const imported = await callTool("form_import", { uiSchema: SEARCH_UI, dataSchema: SEARCH_DATA });
    const design = imported.text.slice(imported.text.indexOf('name "'));
    const exported = await callTool("form_export", { design });
    expect(exported.isError).toBe(false);
    expect(exported.text).toContain("exported 3 element(s), 2 control(s)");
    expect(JSON.parse(exported.text.slice(exported.text.indexOf("{")))).toEqual(SEARCH_UI);
  });

  test("form_check reports the problems it finds", async () => {
    const { text } = await callTool("form_check", { uiSchema: { type: "Control" }, dataSchema: SEARCH_DATA });
    expect(text).toContain("ERROR Control has no scope");
  });

  test("node_add, node_update and node_delete edit layers", async () => {
    const added = await callTool("node_add", {
      design: DESIGN,
      type: "text",
      parent: "0",
      name: "Subtitle",
      x: 16,
      y: 60,
      width: 120,
      height: 20,
      text: "Hello",
    });
    expect(added.isError).toBe(false);
    expect(added.text).toContain('Added text "Subtitle" #0.2 inside Card');
    const design1 = added.text.slice(added.text.indexOf('name "test"'));
    expect(parseDesign(design1).root[0].children.map((child) => child.name)).toEqual(["Title", "Badge", "Subtitle"]);

    const updated = await callTool("node_update", { design: design1, id: "0.2", patch: { text: "Changed", width: 150, fill: "#ff0000", radius: 12 } });
    expect(updated.isError).toBe(false);
    expect(updated.text).toContain('Updated "Subtitle" #0.2');
    const design2 = updated.text.slice(updated.text.indexOf('name "test"'));
    const subtitle = parseDesign(design2).root[0].children[2];
    expect(subtitle).toMatchObject({ text: "Changed", w: 150, fill: "#ff0000", radius: 12 });

    const deleted = await callTool("node_delete", { design: design2, id: "0.2" });
    expect(deleted.isError).toBe(false);
    expect(deleted.text).toContain('Deleted text "Subtitle"');
    expect(parseDesign(deleted.text.slice(deleted.text.indexOf('name "test"'))).root[0].children).toHaveLength(2);

    expect((await callTool("node_add", { design: DESIGN, type: "rect", parent: "9" })).text).toContain("no node with id 9");
    expect((await callTool("node_update", { design: DESIGN, id: "9", name: "x" })).text).toContain("no node with id 9");
    expect((await callTool("node_delete", { design: DESIGN, id: "9" })).text).toContain("no node with id 9");
  });

  test("node_add creates ready-made components and icon layers", async () => {
    const added = await callTool("node_add", { design: DESIGN, type: "button", parent: "0", x: 16, y: 80 });
    expect(added.isError).toBe(false);
    const design = added.text.slice(added.text.indexOf('name "test"'));
    const button = parseDesign(design).root[0].children[2];
    expect(button.component).toBe("button");
    const icon = await callTool("node_add", { design: DESIGN, type: "icon", parent: "0", icon: "mdi:home" });
    expect(icon.isError).toBe(false);
    expect(parseDesign(icon.text.slice(icon.text.indexOf('name "test"'))).root[0].children[2].icon).toEqual({ set: "mdi", name: "home" });
  });

  test("token_set sets and removes tokens", async () => {
    const set = await callTool("token_set", { design: DESIGN, name: "accent", value: "#123456" });
    expect(set.isError).toBe(false);
    expect(set.text).toContain("Token accent = #123456");
    const design1 = set.text.slice(set.text.indexOf('name "test"'));
    expect(parseDesign(design1).tokens.accent).toBe("#123456");
    const removed = await callTool("token_set", { design: design1, name: "accent", value: null });
    expect(removed.text).toContain("Removed token accent");
    expect(parseDesign(removed.text.slice(removed.text.indexOf('name "test"'))).tokens.accent).toBeUndefined();
    expect((await callTool("token_set", { design: DESIGN, name: "missing", remove: true })).text).toContain("Token missing was not set");
  });

  test("component_create marks a layer as a reusable component", async () => {
    const design = `name "Components"\n\nframe "Home" 0 0 320 480 {\n  rect "Badge" 10 10 60 40 {\n    fill #ff8800\n  }\n}\n`;
    const made = await callTool("component_create", { design, id: "0.0", name: "Badge" });
    expect(made.isError).toBe(false);
    expect(made.text).toContain('Made "Badge" #0.0 the component "Badge"');
    const updated = parseDesign(made.text.slice(made.text.indexOf('name "Components"')));
    expect(updated.root[0].children[0].master).toBe("Badge");
    const screen = await callTool("component_create", { design, id: "0" });
    expect(screen.isError).toBe(true);
    expect(screen.text).toContain("screen cannot be a component");
  });

  test("checks_run reports design check findings", async () => {
    const lowContrast = `name "Checks"\n\nframe "Home" 0 0 320 480 {\n  fill #000000\n  text "Low" 20 20 160 24 {\n    text "Low contrast"\n    color #111111\n    size 16\n  }\n}\n`;
    const report = await callTool("checks_run", { design: lowContrast });
    expect(report.isError).toBe(false);
    expect(report.text).toMatch(/ERROR \[Contrast\]/);
    const json = await callTool("checks_run", { design: lowContrast, format: "json" });
    const findings = JSON.parse(json.text) as Array<{ severity: string; nodeId?: string }>;
    expect(findings[0].severity).toBe("error");
    expect(findings[0].nodeId).toBeDefined();
  });

  test("render_png returns PNG image content with the requested dimensions", async () => {
    const result = await callToolContent("render_png", { design: FLOW, screen: "Login", state: "error", scale: 2 });
    expect(result.isError).toBe(false);
    expect(String(result.content[0]?.text)).toContain('rendered screen "Login" · state "error"');
    const image = result.content.find((entry) => entry.type === "image") as { data: string; mimeType: string } | undefined;
    expect(image?.mimeType).toBe("image/png");
    const bytes = Buffer.from(image!.data, "base64");
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([640, 960]);
  });

  test("render_png can save to a file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "slate-png-"));
    const path = join(dir, "flow.png");
    const result = await callTool("render_png", { design: FLOW, screen: "Login", out: path });
    expect(result.isError).toBe(false);
    expect(result.text).toContain(path);
    expect([...readFileSync(path).subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });

  test("code_export answers with code, and with the parts of code that is too long", async () => {
    const theme = await callTool("code_export", { design: FLOW, format: "css" });
    expect(theme.text).toContain(":root {");
    const screen = await callTool("code_export", { design: FLOW, format: "react", screen: "Login", state: "error" });
    expect(screen.text).toContain("export function ");

    const card = (at: number): string => `    text "Row ${at}" 24 ${at * 40} 300 24 {\n      size 14\n      color #12345${at % 10}\n    }\n`;
    const long = `frame "List" 0 0 390 16000 {\n  frame "Rows" 0 0 390 16000 {\n${Array.from({ length: 400 }, (_, at) => card(at)).join("")}  }\n}\n`;
    const parts = await callTool("code_export", { design: long, format: "react" });
    expect(parts.text.length).toBeLessThan(500);
    expect(parts.text).toMatch(/- 0\.0 "Rows": [\d,]+ characters/);
    const row = await callTool("code_export", { design: long, format: "daisyui", layer: "0.0.7" });
    expect(row.text).toContain("Row 7");

    const path = join(mkdtempSync(join(tmpdir(), "slate-code-")), "list.tsx");
    expect((await callTool("code_export", { design: long, format: "react", out: path })).text).toContain(path);
    expect(readFileSync(path, "utf8")).toContain("Row 399");
    expect((await callTool("code_export", { design: long, format: "vue" })).isError).toBe(true);
  });

  test("render_png draws the icons that come with Slate", async () => {
    const pictureOf = async (icon: string): Promise<string> => {
      const design = `frame "Bar" 0 0 40 40 {\n  icon "Icon" 8 8 24 24 {\n    icon iconify ${icon}\n  }\n}\n`;
      const { content } = await callToolContent("render_png", { design });
      return (content.find(({ type }) => type === "image") as { data: string }).data;
    };
    const placeholder = await pictureOf("nowhere home");
    expect(await pictureOf("nowhere search")).toBe(placeholder);
    expect(await pictureOf("ic baseline-home")).not.toBe(placeholder);
    expect(await pictureOf("ic baseline-home")).not.toBe(await pictureOf("ic baseline-search"));
  });

  test("i18n_export writes messages as json or properties", async () => {
    const design = `name "Form"\n\njf-messages {"plant.name":"Pflanzenname","ok":"OK"}\n\nframe "Form" 0 0 100 100 {\n}\n`;
    const json = await callTool("i18n_export", { design, format: "json" });
    expect(json.isError).toBe(false);
    expect(JSON.parse(json.text)).toEqual({ ok: "OK", "plant.name": "Pflanzenname" });
    const properties = await callTool("i18n_export", { design, format: "properties" });
    expect(properties.text).toContain("plant.name=Pflanzenname");
    expect(JSON.parse((await callTool("i18n_export", { design: DESIGN })).text)).toEqual({ Card_title: "Title" });
    expect((await callTool("i18n_export", { design: DESIGN, language: "fr" })).text).toContain('no texts in "fr"');
    expect((await callTool("i18n_export", { design: 'name "Empty"\n' })).text).toContain("has no texts");
  });

  test("layout_compute shows JSONForms bindings", async () => {
    const imported = await callTool("form_import", { uiSchema: SEARCH_UI, dataSchema: SEARCH_DATA });
    const design = imported.text.slice(imported.text.indexOf('name "'));
    const { text } = await callTool("layout_compute", { design });
    expect(text).toContain("jf HorizontalLayout");
    expect(text).toContain("jf Control #/properties/city");
  });

  test("layout_fit reports the camera for a viewport", async () => {
    const { text } = await callTool("layout_fit", { design: DESIGN, width: 400, height: 300 });
    expect(text).toContain("viewport 400×300");
    expect(text).toMatch(/zoom [\d.]+/);
  });

  test("a design can come from a file path", async () => {
    const dir = mkdtempSync(join(tmpdir(), "slate-mcp-"));
    const path = join(dir, "card.slate");
    writeFileSync(path, DESIGN);
    const { text } = await callTool("layout_compute", { path });
    expect(text).toContain("Card [frame]");
  });

  test("errors come back as tool errors, not crashes", async () => {
    expect((await callTool("layout_compute", {})).text).toContain("pass the design");
    expect((await callTool("layout_node", { design: DESIGN, id: "nope" })).text).toContain("no node with id nope");
    expect((await callTool("layout_node", { design: DESIGN, node: "0" })).text).toContain('there is no argument "node"');
    expect((await callTool("node_delete", { design: DESIGN })).text).toContain('missing "id"');
    expect((await callTool("checks_run", { design: DESIGN, format: "xml" })).text).toContain("must be one of text, json");
  });

  test("unknown methods get JSON-RPC errors and ping answers", async () => {
    send({ jsonrpc: "2.0", id: 90, method: "bogus/method" });
    expect((await next()).error?.code).toBe(-32601);
    send({ jsonrpc: "2.0", id: 92, method: "tools/call", params: { name: "layout_guess", arguments: {} } });
    expect((await next()).error).toEqual({ code: -32602, message: "Unknown tool: layout_guess" });
    send({ jsonrpc: "2.0", id: 91, method: "ping" });
    expect((await next()).result).toEqual({});
  });
});

describe("requirement tools", () => {
  const SHOP = `name "Shop"
requirement "R-1" title "Pay by card" under "Checkout"
requirement "R-2" title "Leave a review"
frame "Cart" 0 0 320 480 {
  tracks "R-1"
  rect "Buy" 10 10 80 40 {
  }
  rect "Row" 10 60 80 40 {
  }
  rect "Row" 10 110 80 40 {
  }
}
`;

  test("list what is designed and what is open", async () => {
    const all = await call("requirements_list", { design: SHOP });
    expect(all).toContain("1 of 2 requirements are designed.");
    expect(all).toMatch(/R-1: Pay by card -> #\S+ Cart/);
    const open = await call("requirements_list", { design: SHOP, show: "open" });
    expect(open).toContain("R-2: Leave a review -> not designed");
    expect(open).not.toContain("Pay by card");
    expect(await call("requirements_list", { design: SHOP, search: "CARD pay" })).not.toContain("Leave a review");
  });

  test("link a layer by its name, and take the link away", async () => {
    const linked = await call("requirement_link", { design: SHOP, id: "buy", ref: "R-2" });
    expect(linked).toContain("covers R-2");
    expect(linked).toContain('tracks "R-2"');
    expect(await call("requirement_link", { design: SHOP, id: "Cart", ref: "R-1", remove: true })).not.toMatch(/^ *tracks "R-1"/m);
    expect(await call("requirement_link", { design: SHOP, id: "Buy", ref: "https://site.example.com/browse/SHOP-12" })).toContain('tracks "SHOP-12"');
  });

  test("say what is wrong with a link", async () => {
    const link = (id: string, ref: string): Promise<string> => Promise.resolve(call("requirement_link", { design: SHOP, id, ref }));
    await expect(link("Row", "R-1")).rejects.toThrow('2 layers are called "Row"');
    await expect(link("Nothing", "R-1")).rejects.toThrow("layout_compute lists all layers");
    await expect(link("Buy", "R-9")).rejects.toThrow("no requirement R-9");
    await expect(link("Buy", "pay by card")).rejects.toThrow("is no requirement");
  });

  test("write new ones below their heading", async () => {
    const added = await call("requirement_add", { design: SHOP, text: "# Checkout\n- Pay later\n- Pay with a voucher" });
    expect(added).toContain("Added R-3, R-4");
    expect(added).toContain('requirement "R-3" title "Pay later" under "Checkout"');
    await expect(Promise.resolve(call("requirement_add", { design: SHOP, text: " \n" }))).rejects.toThrow("one per line");
  });
});

// ------------------------------------------------------------- the helpers

describe("slate-layout helpers", () => {
  const doc = (): DesignDoc => assignPathIds(parseDesign(DESIGN));

  test("formatTree can start at one node", () => {
    const design = doc();
    const badgeId = design.root[0].children[1].id;
    const text = formatTree(design, { under: badgeId });
    expect(text).toContain("Badge [rect]");
    expect(text).not.toContain("Card [frame]");
  });

  test("describeNode lists style, text and children", () => {
    const design = doc();
    const title = describeNode(design, design.root[0].children[0].id);
    expect(title).toContain("Title [text]");
    expect(title).toContain('text    "Title"  16px / 600');
    const card = describeNode(design, design.root[0].id);
    expect(card).toContain("children (2):");
  });

  test("a clean design passes the check", () => {
    // The badge overlaps the title rect? No - different rows; but the card itself has no issues.
    const text = checkDesign(doc());
    expect(text).toContain("0 problem(s)");
  });

  test("placeNode clamps the size like the editor", () => {
    const design = doc();
    const id = design.root[0].children[1].id;
    expect(placeNode(design, { id, width: 0, height: -5 })).toContain("Badge is now 1×1");
    expect(design.root[0].children[1]).toMatchObject({ w: 1, h: 1 });
  });

  test("stackFrame only stacks frames", () => {
    const design = doc();
    expect(() => stackFrame(design, { id: design.root[0].children[0].id, direction: "row" })).toThrow(/not a frame/);
  });

  test("loadDesign needs a design or an existing file", async () => {
    await expect(loadDesign({})).rejects.toThrow(/pass the design/);
    await expect(loadDesign({ path: "/definitely/not/there.slate" })).rejects.toThrow(/no design file/);
    const inline = await loadDesign({ design: DESIGN, path: "/definitely/not/there.slate" });
    expect(inline.name).toBe("test");
  });

  test("fitDocument rejects a non-positive viewport", () => {
    expect(() => fitDocument(doc(), 0, 100)).toThrow(/positive/);
  });

  test("malformed designs name the line", () => {
    expect(() => parseDesign('name "x"\nframe "F" 0 0 10 10 {\n')).toThrow(/line/);
  });
});

describe("flow tools", () => {
  test("flow_overview lists screens, states, links and the start", () => {
    const text = flowOverview(parseDesign(FLOW));
    expect(text).toContain("2 screen(s), 3 state(s), 2 link(s), 0 issue(s)");
    expect(text).toContain("start Login");
    expect(text).toContain("- Login (start): states default, error; 1 out, 1 in");
    expect(text).toContain("-> Home  from Sign in");
  });

  test("flow_link points a layer at a screen and state and returns the design", async () => {
    const doc = await loadDesign({ design: FLOW });
    const text = linkLayer(doc, { id: "0.0", screen: "Login", state: "error" });
    expect(text).toContain("Sign in links to Login · error");
    expect(doc.root[0].children[0].link).toEqual({ screen: "Login", state: "error" });
  });

  test("flow_link rejects unknown screens and states", async () => {
    const doc = await loadDesign({ design: FLOW });
    expect(() => linkLayer(doc, { id: "0.0", screen: "Nope" })).toThrow(/no screen "Nope"/);
    expect(() => linkLayer(doc, { id: "0.0", screen: "Home", state: "nope" })).toThrow(/no state "nope"/);
    expect(() => linkLayer(doc, { id: "9", screen: "Home" })).toThrow(/no node/);
  });

  test("flow_screen sets the id, state and start flag", async () => {
    const doc = await loadDesign({ design: FLOW });
    const text = setScreen(doc, { id: "1", screen: "Dashboard", state: "empty", start: true });
    expect(text).toContain("Home: Dashboard · empty (start)");
    expect(doc.root[0].screen?.start).toBe(false);
    expect(doc.root[1].screen).toMatchObject({ id: "Dashboard", state: "empty", start: true });
  });

  test("flow_screen only works on root frames", async () => {
    const doc = await loadDesign({ design: FLOW });
    expect(() => setScreen(doc, { id: "0.0", state: "x" })).toThrow(/root frame/);
    expect(() => setScreen(doc, { id: "9", state: "x" })).toThrow(/no node/);
  });

  test("flow_export prints mermaid, json or bpmn", async () => {
    const doc = await loadDesign({ design: FLOW });
    expect(exportFlow(doc, "mermaid")).toStartWith("flowchart LR");
    const json = JSON.parse(exportFlow(doc, "json"));
    expect(json.start).toBe("Login");
    expect(json.links).toHaveLength(2);
    expect(exportFlow(doc, "bpmn")).toContain("<bpmn:userTask");
    expect(() => exportFlow(doc, "yaml")).toThrow(/mermaid, json or bpmn/);
  });

  test("the call switch routes flow tools", async () => {
    expect(await call("flow_overview", { design: FLOW })).toContain("2 screen(s)");
    const exported = await call("flow_export", { design: FLOW, format: "json" });
    expect(JSON.parse(exported).screens).toHaveLength(2);
    expect(await call("mock_export", { design: FLOW, screen: "Login" })).toStartWith("<svg ");
    expect(await call("mock_export", { design: 'frame "Bar" 0 0 40 40 {\n  icon "Home" 0 0 24 24 {\n    icon iconify ic baseline-home\n  }\n}\n' })).toContain(
      "<path",
    );
  });

  test("mock_export draws the states side by side with titles", () => {
    const doc = parseDesign(FLOW);
    const svg = exportMockImage(doc, { screen: "Login" });
    expect(svg).toStartWith("<svg ");
    expect(svg).toContain(">Login · default</text>");
    expect(svg).toContain(">Login · error</text>");
    // Both state frames are 320 wide: padding + 320 + gap + 320 + padding.
    expect(svg).toContain('width="720"');
  });

  test("mock_export can pick one state, drop titles and reports unknown ones", () => {
    const doc = parseDesign(FLOW);
    const svg = exportMockImage(doc, { screen: "Login", state: "error", titles: false });
    expect(svg).not.toContain("<text");
    expect(() => exportMockImage(doc, { screen: "Login", state: "nope" })).toThrow(/no state "nope"/);
    expect(() => exportMockImage(doc, { screen: "Nope" })).toThrow(/no screen "Nope"/);
  });
});

describe("icon nodes", () => {
  const ICONS = `name "icons"

icon "Home" 10 10 24 24 {
  icon mui Home filled
  color #112233
}

icon "Cart" 40 10 24 24 {
  icon iconify mdi cart
}
`;

  test("describeNode reports the icon and its color", () => {
    const design = assignPathIds(parseDesign(ICONS));
    const text = describeNode(design, "0");
    expect(text).toContain("Home [icon]");
    expect(text).toContain("icon    Home · MUI filled  #112233");
  });

  test("formatTree marks icon layers", () => {
    const design = assignPathIds(parseDesign(ICONS));
    const text = formatTree(design);
    expect(text).toContain("icon Home · MUI filled");
    expect(text).toContain("icon mdi:cart");
  });
});
