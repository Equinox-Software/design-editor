import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dir, "../..");

describe("Tailwind and daisyUI styling", () => {
  test("declares Tailwind, daisyUI and their build tooling", async () => {
    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as { scripts: Record<string, string>; devDependencies: Record<string, string> };
    expect(pkg.devDependencies.tailwindcss).toBeTruthy();
    expect(pkg.devDependencies.daisyui).toBeTruthy();
    expect(pkg.devDependencies["@tailwindcss/cli"]).toBeTruthy();
    expect(pkg.scripts["css:build"]).toContain("@tailwindcss/cli");
    expect(pkg.scripts.build).toContain("css:build");
    expect(pkg.scripts.dev).toContain("css:build");
  });

  test("adapts Tailwind and daisyUI themes to Slate's identity", async () => {
    const source = await readFile(join(root, "src", "tailwind.css"), "utf8");
    expect(source).toContain('@import "tailwindcss"');
    expect(source).toContain('@plugin "daisyui"');
    expect(source).toMatch(/@plugin "daisyui\/theme"\s*\{\s*name: "light"/);
    expect(source).toMatch(/@plugin "daisyui\/theme"\s*\{\s*name: "dark"/);
    expect(source).toContain("--color-primary: var(--accent)");
    expect(source).toContain("--color-base-100: var(--surface)");
    expect(source).toContain("--color-error: var(--danger)");
    expect(source).toContain("--color-slate-surface: var(--surface)");
    expect(source).toContain("--color-slate-accent: var(--accent)");
    expect(source).toContain("--color-brand-cobalt: #3f57d4");
    expect(source).toContain("--color-brand-sun: #f2b84b");
    expect(source).toContain("--font-display: var(--font-display)");
  });

  test("the compiled stylesheet contains the themes, utilities and daisyUI components used by the app", async () => {
    const css = await readFile(join(root, "styles/tailwind.css"), "utf8");
    expect(css).toContain("tailwindcss");
    expect(css).toContain(".bg-slate-surface");
    expect(css).toContain(".text-slate-muted");
    expect(css).toContain(".border-slate-border");
    expect(css).toContain("--color-base-100: var(--surface)");
    expect(css).toContain("--color-primary: var(--accent)");
    expect(css).toContain(".btn-primary");
    expect(css).toContain(".card");
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain("prefers-reduced-motion");
  });

  test("new UI uses daisyUI components and Tailwind utilities", async () => {
    const tour = await readFile(join(root, "src", "tour.ts"), "utf8");
    const dialog = await readFile(join(root, "src", "ui", "dialog.ts"), "utf8");
    for (const token of ["btn btn-primary", "card", "badge", "kbd", "bg-slate-surface", "text-slate-muted", "rounded-2xl"]) {
      expect(tour).toContain(token);
    }
    expect(dialog).toContain("btn btn-primary");
    expect(dialog).toContain("bg-slate-surface");
  });
});
