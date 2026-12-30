import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStylesheet } from "../../server/stylesheet.ts";

const root = join(import.meta.dir, "../..");
const generatedPath = join(root, "styles", "tailwind.generated.css");
const lines = (text: string): string => text.replaceAll("\r\n", "\n").trim();

describe("Tailwind and daisyUI", () => {
  test("the generated styles are up to date", async () => {
    const folder = await mkdtemp(join(tmpdir(), "slate-css-"));
    try {
      const out = join(folder, "out.css");
      const run = Bun.spawn([process.execPath, "run", "tailwindcss", "-i", "styles/tailwind.css", "-o", out], {
        windowsHide: true,
        cwd: root,
        env: process.env,
        stdout: "ignore",
        stderr: "pipe",
      });
      expect(await run.exited).toBe(0);
      expect(lines(await readFile(out, "utf8"))).toBe(lines(await readFile(generatedPath, "utf8")));
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }, 60_000);

  test("follow the colors of Slate's themes", async () => {
    const css = await readFile(generatedPath, "utf8");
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

  test("leave the classes alone that Slate defines itself", async () => {
    const css = await readFile(generatedPath, "utf8");
    for (const name of ["menu", "skeleton", "tab", "loading"]) expect(css).not.toMatch(new RegExp(`\\.${name}[ ,:{]`));
  });
});

describe("the look of the editor", () => {
  test("has one scale of text sizes and corners", async () => {
    const odd: string[] = [];
    for await (const file of new Bun.Glob("*.css").scan(join(root, "styles"))) {
      if (file.startsWith("tailwind")) continue;
      const css = await readFile(join(root, "styles", file), "utf8");
      for (const [line, property, value] of css.matchAll(/(font-size|border(?:-[a-z]+){0,2}-radius): ([^;]+);/g)) {
        // Marks of one or two pixels have corners of their own, and nothing is as good as no size.
        const isFine =
          property === "font-size" ? /^(var\(--type-|0$|inherit$|[\d.]+em$)/.test(value) : /--(radius|round|marker)|^(0|[12]px|50%|999px|inherit)$/.test(value);
        if (!isFine) odd.push(`${file}: ${line}`);
      }
    }
    expect(odd).toEqual([]);
  });
});

describe("the joined stylesheet", () => {
  test("puts Slate's own styles between daisyUI and the utilities", async () => {
    const css = await readStylesheet(join(root, "styles.css"));
    expect(css).toContain("@layer theme, base, utilities.daisyui, utilities.slate, utilities;");
    expect(css).toContain("@layer utilities.slate {");
    expect(css).not.toMatch(/^@import/m);
  });
});
