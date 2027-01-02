import { expect, test } from "bun:test";
import { join } from "node:path";
import { handleMessage } from "../../mcp/rpc.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { createDoc, createNode } from "../../src/core/design/model.ts";

const samples = join(import.meta.dir, "../../samples");
/** About 5,000 tokens. Longer answers push the task of an agent out of its context. */
const LONG_ANSWER = 20_000;
/** What an agent reads about the tools before it does anything. */
const TOOL_LIST = 29_700;
const KNOWN_LONG = ["layout_compute", "mock_export"];

interface Listed {
  name: string;
  inputSchema: { properties: Record<string, unknown>; required?: string[] };
  annotations: { readOnlyHint: boolean };
}

async function ask(method: string, params: object = {}): Promise<unknown> {
  const answer = (await handleMessage({ id: 1, method, params: { ...params } })) as { result: unknown };
  return answer.result;
}

test("the list of tools stays short", async () => {
  expect(JSON.stringify(await ask("tools/list")).length).toBeLessThanOrEqual(TOOL_LIST);
});

/** The tools that read a design and need nothing else, with the length of their answer. */
async function answerLengths(design: string): Promise<Record<string, number>> {
  const { tools } = (await ask("tools/list")) as { tools: Listed[] };
  const readers = tools.filter(({ inputSchema, annotations }) => annotations.readOnlyHint && inputSchema.properties.design && !inputSchema.required?.length);
  const lengths: Record<string, number> = {};
  for (const { name } of readers) {
    const { content } = (await ask("tools/call", { name, arguments: { design } })) as { content: Array<{ text?: string }> };
    lengths[name] = content.reduce((sum, { text = "" }) => sum + text.length, 0);
  }
  return lengths;
}
const tooLong = (lengths: Record<string, number>): string[] => Object.keys(lengths).filter((name) => lengths[name] > LONG_ANSWER);

test("tools that read a sample answer briefly", async () => {
  for (const name of [...new Bun.Glob("*.slate").scanSync({ cwd: samples })].sort()) {
    const lengths = await answerLengths(await Bun.file(join(samples, name)).text());
    expect(Object.keys(lengths).length).toBeGreaterThan(8);
    expect([name, tooLong(lengths)]).toEqual([name, []]);
  }
});

test("only known tools answer at length about a design with 60 screens", async () => {
  const design = createDoc("Large");
  for (let screen = 0; screen < 60; screen++) {
    const children = Array.from({ length: 12 }, (_, row) => createNode("text", { name: `Row ${row}`, x: 16, y: 16 + row * 40, w: 300, h: 24 }));
    design.root.push(createNode("frame", { name: `Screen ${screen}`, x: screen * 420, y: 0, w: 360, h: 640, children }));
  }
  // An entry that is no longer needed has to leave the list.
  expect(tooLong(await answerLengths(serializeDesign(design)))).toEqual(KNOWN_LONG);
});
