import { expect, test } from "bun:test";
import { dirname, join } from "node:path";
import { compile } from "tailwindcss";
import { exportCode } from "../../../src/exchange/web/export-code.ts";
import { allComponents, readSamples } from "./designs.ts";

const TAILWIND = dirname(Bun.resolveSync("tailwindcss/package.json", import.meta.dir));

/** Classes that have no rules of their own, of all in the code. */
async function withoutRules(theme: string, html: string): Promise<string[]> {
  const { build } = await compile(`@import "tailwindcss";\n@plugin "daisyui";\n${theme}`, {
    base: import.meta.dir,
    loadModule: async (id, base) => ({ path: id, base, module: (await import(id)).default }),
    loadStylesheet: async (id, base) => {
      const path = id === "tailwindcss" ? join(TAILWIND, "index.css") : join(base, id);
      return { path, base: dirname(path), content: await Bun.file(path).text() };
    },
  });
  const names = new Set([...html.matchAll(/ class="([^"]*)"/g)].flatMap(([, value]) => value.replaceAll("&quot;", '"').split(" ")));
  return [...names].filter((name) => {
    const selector = `.${name.replace(/[^\w-]/g, (character) => `\\${character}`)}`;
    return !build([name])
      .split(selector)
      .slice(1)
      .some((rest) => /^[^\w-]/.test(rest));
  });
}

test("Tailwind CSS and daisyUI know every class in the code", async () => {
  for (const [name, doc] of [...(await readSamples()), ["components", allComponents()] as const]) {
    const unknown = await withoutRules(exportCode(doc, "daisyui-theme").text, exportCode(doc, "daisyui").text);
    expect([name, unknown]).toEqual([name, []]);
  }
}, 30_000);
