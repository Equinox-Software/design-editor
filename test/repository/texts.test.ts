import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import en from "../../messages/en.json";
import { expectKnown, moreThan, readKnown } from "./known.ts";
import { literalTexts } from "./literal-texts.ts";

const root = join(import.meta.dir, "../..");
async function sources(pattern: string): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (const path of [...new Bun.Glob(pattern).scanSync({ cwd: root })].map((file) => file.replaceAll("\\", "/")).sort())
    if (!path.startsWith("src/paraglide/")) found.set(path, await Bun.file(join(root, path)).text());
  return found;
}

describe("texts for people", () => {
  test("are told apart from other strings", () => {
    const code =
      'button("Save", key === "Open", "btn-primary"); if (k === "Enter") throw new Error("Not so"); toast(`Saved ${name}`); on("Escape"); types.includes("Files"); font("Inter, sans-serif");';
    expect(literalTexts("a.ts", code)).toEqual(["Save", "Saved "]);
  });

  test("come from messages/", async () => {
    const found: Record<string, number> = {};
    for (const [file, code] of await sources("src/{app,canvas,features,ui}/**/*.ts")) {
      const count = literalTexts(file, code).length;
      if (count > 0) found[file] = count;
    }
    await expectKnown("literalTexts", found, moreThan(found, (await readKnown()).literalTexts));
  });

  test("are all shown somewhere", async () => {
    const used = new Set<string>();
    for (const code of (await sources("src/**/*.ts")).values()) for (const [, key] of code.matchAll(/\bm\.(\w+)/g)) used.add(key);
    const unused = Object.keys(en).filter((key) => key !== "$schema" && !used.has(key));
    const known = new Set((await readKnown()).unusedMessages);
    await expectKnown(
      "unusedMessages",
      unused,
      unused.filter((key) => !known.has(key)),
    );
  });
});
