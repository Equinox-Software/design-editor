import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { readStylesheet } from "../../server/stylesheet.ts";

const root = join(import.meta.dir, "../..");
const source = await Bun.file(join(root, "src/styles.css")).text();
const css = await readStylesheet(root);
const written = new Map<string, string>([["index.html", await Bun.file(join(root, "index.html")).text()]]);
for await (const file of new Bun.Glob("src/{app,canvas,features,ui}/**/*.ts").scan({ cwd: root }))
  written.set(file.replaceAll("\\", "/"), await Bun.file(join(root, file)).text());

describe("Tailwind and daisyUI", () => {
  test("follow the colors of Slate's themes", () => {
    for (const color of [
      "--color-base-100: var(--surface)",
      "--color-primary: var(--accent)",
      ".btn-primary",
      ".toggle-sm",
      ".input-sm",
      ".select-sm",
      ".alert-soft",
    ])
      expect(css).toContain(color);
  });

  test("leave the names alone that Slate uses itself", () => {
    for (const name of ["menu", "skeleton", "tab"]) expect(css).not.toMatch(new RegExp(`^\\s*\\.${name}[ ,:{]`, "m"));
  });

  test("Slate's own rules are between daisyUI and the utilities", () => {
    expect(css).toContain("@layer theme, base, utilities.daisyui, utilities.slate, utilities;");
    expect(css).not.toMatch(/^@import/m);
  });
});

describe("the look of the editor", () => {
  test("has one scale of text sizes and corners", () => {
    const odd: string[] = [];
    for (const [file, text] of written)
      for (const [look] of text.matchAll(/(?<![\w-])(?:text-\[[\d.]+(?:px|rem)\]|rounded(?:-[trblse]{1,2})?-\[[\d.]+(?:px|rem)\])/g))
        // Marks of a pixel have corners of their own, and nothing is as good as no size.
        if (!/\[(?:0px|1px)\]$/.test(look)) odd.push(`${file}: ${look}`);
    for (const [line, value] of source.matchAll(/(?:font-size|border-radius): ([^;]+);/g)) if (!/var\(--|^50%$/.test(value)) odd.push(line);
    expect(odd).toEqual([]);
  });

  test("does not ask what is somewhere in the stage", () => {
    // Every change of a layer would make the browser look through the whole stage again, in each frame of a drag.
    expect([...written].filter(([, text]) => text.includes("#stage:has(")).map(([file]) => file)).toEqual([]);
    expect(source).not.toContain("#stage:has(");
  });
});
