import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { designChecks } from "../../src/core/checks/checks.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { expectKnown, moreThan, readKnown } from "./known.ts";

const root = join(import.meta.dir, "../..");
const folder = join(root, "samples");
const pictures = join(import.meta.dir, "pictures");
const samples = [...new Bun.Glob("*.slate").scanSync({ cwd: folder })].sort();
const read = (name: string): Promise<string> => Bun.file(join(folder, name)).text();

describe("the samples", () => {
  test("are written the way `slate fmt` writes them, below an opening comment", async () => {
    for (const name of samples) {
      const text = (await read(name)).replace(/^(?:#.*\n)+\n/, "");
      expect([name, serializeDesign(parseDesign(text))]).toEqual([name, text]);
    }
  });

  test("have no more findings than known", async () => {
    const known = (await readKnown()).sampleFindings;
    const found: typeof known = {};
    for (const name of samples) {
      for (const { kind } of designChecks(parseDesign(await read(name)))) {
        const counts = (found[name] ??= {});
        counts[kind] = (counts[kind] ?? 0) + 1;
      }
    }
    await expectKnown(
      "sampleFindings",
      found,
      Object.entries(found).flatMap(([name, counts]) => moreThan(counts, known[name]).map((line) => `${name}, ${line}`)),
    );
  });

  test("look as they did", async () => {
    // Each in a process of its own: icons that another test loaded would show up here.
    const changed = await Promise.all(
      samples.map(async (name) => {
        const run = Bun.spawn([process.execPath, join(root, "slate.ts"), "render", join(folder, name), "--svg", "--out", "-"], {
          env: process.env,
          stderr: "ignore",
          windowsHide: true,
        });
        const drawn = await new Response(run.stdout).text();
        const path = join(pictures, `${name}.svg`);
        if (process.env.UPDATE_PICTURES) await Bun.write(path, drawn);
        return drawn === (await Bun.file(path).text()) ? [] : [`${name}.svg`];
      }),
    );
    expect(changed.flat(), "Look at them after UPDATE_PICTURES=1 bun test test/repository").toEqual([]);
  }, 30_000);
});
