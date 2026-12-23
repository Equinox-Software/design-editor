import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assignPathIds,
  checkDesign,
  describeNode,
  fitDocument,
  formatTree,
  loadDesign,
  placeNode,
  stackFrame,
} from "../mcp/slate-layout.ts";
import { parseDesign } from "../design-editor/src/format.ts";
import type { DesignDoc } from "../design-editor/src/model.ts";

const script = join(import.meta.dir, "..", "mcp", "slate-layout.ts");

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
    (proc.stdin as { write: (data: string) => void }).write(JSON.stringify(message) + "\n");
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

  /** Calls a tool and returns its text (or the isError flag with the text). */
  const callTool = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> => {
    const id = nextId++;
    send({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
    const response = await next();
    const content = response.result?.content as Array<{ text: string }>;
    return { text: content[0].text, isError: response.result?.isError === true };
  };

  beforeAll(() => {
    proc = Bun.spawn(["bun", script], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
    reader = (proc.stdout as ReadableStream<Uint8Array>).getReader();
  });

  afterAll(async () => {
    (proc.stdin as { end: () => void }).end();
    await proc.exited;
  });

  test("initialize reports the server identity", async () => {
    send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } } });
    const response = await next();
    expect(response.result?.serverInfo).toEqual({ name: "slate-layout", version: "1.0.0" });
    expect(response.result?.capabilities).toEqual({ tools: {} });
  });

  test("tools/list exposes the layout tools", async () => {
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const response = await next();
    const tools = response.result?.tools as Array<{ name: string; inputSchema: { required?: string[] } }>;
    expect(tools.map((tool) => tool.name)).toEqual([
      "layout_compute",
      "layout_node",
      "layout_check",
      "layout_place",
      "layout_stack",
      "layout_fit",
      "form_import",
      "form_export",
      "form_check",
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

  test("form_import turns a ui schema into a design", async () => {
    const { text, isError } = await callTool("form_import", { uiSchema: SEARCH_UI, dataSchema: SEARCH_DATA });
    expect(isError).toBe(false);
    expect(text).toContain("imported 3 element(s), 2 control(s)");
    expect(text).toContain("no issues");
    expect(text).toContain("jf-data {");
    expect(text).toContain('jf {"scope":"#/properties/query","type":"Control"}');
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
    expect((await callTool("nope", {})).text).toContain("unknown tool nope");
  });

  test("unknown methods get JSON-RPC errors and ping answers", async () => {
    send({ jsonrpc: "2.0", id: 90, method: "bogus/method" });
    expect((await next()).error?.code).toBe(-32601);
    send({ jsonrpc: "2.0", id: 91, method: "ping" });
    expect((await next()).result).toEqual({});
  });
});

// ------------------------------------------------------------- the helpers

describe("slate-layout helpers", () => {
  const doc = (): DesignDoc => assignPathIds(parseDesign(DESIGN));

  test("formatTree can start at one node", () => {
    const design = doc();
    const badgeId = design.root[0].children[1].id;
    const text = formatTree(design, badgeId);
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
    const text = placeNode(design, { id, width: 0, height: -5 });
    expect(text).toMatch(/rect "Badge" 160 8 1 1/);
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
