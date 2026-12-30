import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { isGlyph } from "../../src/ui/glyphs.ts";

const root = join(import.meta.dir, "../..");
const page = await Bun.file(join(root, "index.html")).text();

describe("the page", () => {
  test("every icon button has an icon that exists and a name", () => {
    const buttons = page.match(/<button[^>]*data-glyph="[^"]*"[^>]*>[^<]*/g)!;
    expect(buttons.length).toBeGreaterThan(20);
    for (const button of buttons) {
      expect(isGlyph(/data-glyph="([^"]*)"/.exec(button)![1])).toBe(true);
      expect(button).toMatch(/aria-label="[^"]+"|>\s*\S/);
    }
  });

  test("the app manifest names files that are there", async () => {
    const manifest = (await Bun.file(join(root, "manifest.webmanifest")).json()) as { icons: Array<{ src: string }> };
    for (const { src } of manifest.icons) expect(await Bun.file(join(root, src)).exists()).toBe(true);
  });

  test("the service worker never keeps answers about projects, agents or sign-ins", async () => {
    const source = await Bun.file(join(root, "sw.js")).text();
    const isPageFile = runInNewContext(`(path) => ${/isPageFile = \(path\) =>\s*(.*);/.exec(source)![1]}`, { URL }) as (path: string) => boolean;
    for (const path of ["", "app.js", "styles.css", "api/docs", "api/docs/changelog", "icons/icon.svg"]) expect(isPageFile(path)).toBe(true);
    for (const path of ["api/projects", "api/projects/demo/file", "api/atlassian", "api/agent/places", "api/live/bridge.js", "api/docs/../projects"])
      expect(isPageFile(path)).toBe(false);
  });
});
