import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { designChecks } from "../../src/core/checks/checks.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";

const root = join(import.meta.dir, "../..");
const folder = join(root, "samples");
const pictures = join(import.meta.dir, "pictures");
const samples = [...new Bun.Glob("*.slate").scanSync({ cwd: folder })].sort();
const WITH_MISTAKES = "checks.slate";
const read = (name: string): Promise<string> => Bun.file(join(folder, name)).text();

describe("the samples", () => {
  test("are written the way `slate fmt` writes them, below an opening comment", async () => {
    for (const name of samples) {
      const text = (await read(name)).replace(/^(?:#.*\n)+\n/, "");
      expect([name, serializeDesign(parseDesign(text))]).toEqual([name, text]);
    }
  });

  test("have no findings, not even warnings", async () => {
    for (const name of samples.filter((sample) => sample !== WITH_MISTAKES))
      expect([name, designChecks(parseDesign(await read(name))).map(({ message }) => message)]).toEqual([name, []]);
  });

  test("have one design with mistakes on purpose, one of each kind", async () => {
    const findings = designChecks(parseDesign(await read(WITH_MISTAKES)));
    expect(findings.map(({ kind, rule, layer }) => `${kind}: ${rule ?? layer ?? "design"}`).sort()).toEqual([
      "Accessibility: link-vague",
      "Contrast: text-contrast",
      "Flow: design",
      "Layout: Misspelled corner",
      "Layout: Without a height",
      "Layout: layer-outside",
      "Targets: target-small",
      "Text: text-cut",
      "Text: text-small",
      "Tokens: token-missing",
      "Translations: design",
      "Viewports: design",
    ]);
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
