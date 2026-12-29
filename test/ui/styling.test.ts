import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStylesheet } from "../../server/stylesheet.ts";

const root = join(import.meta.dir, "../..");
const generatedPath = join(root, "styles", "tailwind.generated.css");
const lines = (text: string): string => text.replaceAll("\r\n", "\n").trim();

describe("Tailwind and daisyUI", () => {
  test("the generated styles of the tour are up to date", async () => {
    const folder = await mkdtemp(join(tmpdir(), "slate-css-"));
    try {
      const out = join(folder, "out.css");
      const run = Bun.spawn([process.execPath, "run", "tailwindcss", "-i", "styles/tailwind.css", "-o", out], { cwd: root, stdout: "ignore", stderr: "pipe" });
      expect(await run.exited).toBe(0);
      expect(lines(await readFile(out, "utf8"))).toBe(lines(await readFile(generatedPath, "utf8")));
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }, 60_000);

  test("follow the colors of Slate's themes", async () => {
    const css = await readFile(generatedPath, "utf8");
    for (const color of ["--color-base-100: var(--surface)", "--color-primary: var(--accent)", ".btn-primary", ".bg-slate-surface", ".text-slate-muted"])
      expect(css).toContain(color);
  });

  test("leave the editor's own classes alone", async () => {
    const css = await readFile(generatedPath, "utf8");
    for (const name of ["menu", "alert", "skeleton", "tab", "input", "select", "toggle", "loading"]) expect(css).not.toMatch(new RegExp(`\\.${name}[ ,:{]`));
    expect(css).not.toContain("::placeholder");
  });
});

describe("the joined stylesheet", () => {
  test("puts Slate's own styles between the themes and the utilities", async () => {
    const css = await readStylesheet(join(root, "styles.css"));
    expect(css).toContain("@layer theme, base, slate, utilities;");
    expect(css).toContain("@layer slate {");
    expect(css).not.toMatch(/^@import/m);
  });
});
