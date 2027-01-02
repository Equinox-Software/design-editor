import { expect, test } from "bun:test";
import { join } from "node:path";
import { CODE_FORMATS, type CodeFormat, exportCode } from "../../../src/exchange/web/export-code.ts";
import { allComponents, readSample } from "./designs.ts";

const folder = join(import.meta.dir, "stored");
const SCREENS: CodeFormat[] = ["react", "daisyui"];

test("the code of the examples is as it was", async () => {
  const examples = [
    { name: "shop-flow", doc: await readSample("shop-flow"), formats: CODE_FORMATS },
    { name: "settings-page", doc: await readSample("settings-page"), formats: SCREENS },
    { name: "dashboard", doc: await readSample("dashboard"), formats: [...SCREENS, "daisyui-theme" as const] },
    { name: "components", doc: allComponents(), formats: SCREENS },
  ];
  const changed: string[] = [];
  for (const { name, doc, formats } of examples) {
    for (const format of formats) {
      const { fileName, text } = exportCode(doc, format);
      // The ending keeps other programs from taking them for code of this project.
      const path = join(folder, `${name}${fileName.slice(fileName.indexOf("."))}.txt`);
      if (process.env.UPDATE_CODE) await Bun.write(path, text);
      if (text !== (await Bun.file(path).text())) changed.push(path);
    }
  }
  expect(changed, "Look at them after UPDATE_CODE=1 bun test test/exchange/web").toEqual([]);
});
