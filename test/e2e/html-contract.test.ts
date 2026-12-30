import { describe, expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { readStylesheet } from "../../server/stylesheet.ts";
import { welcomeDoc } from "../../src/features/projects/welcome.ts";
import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { computeLayout } from "../../src/core/geometry/layout.ts";
import { renderMockImage } from "../../src/exchange/image/export-image.ts";
import { designChecks } from "../../src/core/checks/checks.ts";
import { THEME_VARS } from "../../src/core/product/theme.ts";

const root = join(import.meta.dir, "../..");
const shell = ["src/main.ts", ...new Bun.Glob("src/app/**/*.ts").scanSync({ cwd: root })];
const shellCode = (await Promise.all(shell.map((file) => readFile(join(root, file), "utf8")))).join("\n");

describe("index.html and app shell contract", () => {
  test("every element id is unique and every static selector used by the app shell exists", async () => {
    const html = await readFile(join(root, "index.html"), "utf8");
    const allIds = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    const ids = new Set(allIds);
    expect(allIds).toHaveLength(ids.size);
    const refs = new Set<string>();
    for (const match of shellCode.matchAll(/(?:P|\$)(?:\s*<[^>]+>)?\(\s*"#([A-Za-z0-9_-]+)/g)) refs.add(match[1]);
    for (const match of shellCode.matchAll(/querySelector(?:<[^>]+>)?\(\s*"#([A-Za-z0-9_-]+)/g)) refs.add(match[1]);
    expect(refs.size).toBeGreaterThan(100);
    expect([...refs].filter((id) => !ids.has(id))).toEqual([]);
  });

  test("ARIA references, labels and skip links point to real ids", async () => {
    const html = await readFile(join(root, "index.html"), "utf8");
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
    const orphans: Array<[string, string]> = [];
    for (const attr of ["aria-controls", "aria-labelledby", "for"]) {
      for (const match of html.matchAll(new RegExp(`${attr}="([^"]+)"`, "g"))) {
        for (const id of match[1].split(/\s+/)) if (!ids.has(id)) orphans.push([attr, id]);
      }
    }
    for (const match of html.matchAll(/href="#([A-Za-z0-9_-]+)"/g)) {
      if (!ids.has(match[1])) orphans.push(["href", match[1]]);
    }
    expect(orphans).toEqual([]);
  });

  test("the shell loads local assets and declares viewport, title and theme metadata", async () => {
    const html = await readFile(join(root, "index.html"), "utf8");
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1" />');
    expect(html).toContain('<meta name="color-scheme" content="light dark" />');
    expect(html).toContain("<title>Slate — design lives next to code</title>");
    expect(html).toContain('<link rel="icon" href="./favicon.svg" type="image/svg+xml" />');
    expect(html).toContain('<link rel="stylesheet" href="./styles.css" />');
    expect(html).toContain('<script type="module" src="./app.js"></script>');
    expect(html).toContain('id="brand-island"');
    expect(html).toContain('class="brand-lockup"');
    expect(html).toContain('class="brand-mark"');
    expect(html).toContain('class="brand-word">Slate</span>');
    expect(html).toContain('class="palette-foot"');
    expect(html).toContain('id="ruler-top"');
    expect(html).toContain('id="ruler-left"');
    for (const file of ["styles.css", "favicon.svg"]) {
      expect((await Bun.file(join(root, file)).arrayBuffer()).byteLength).toBeGreaterThan(100);
    }
  });
});

describe("styles.css contract", () => {
  test("every custom property used is defined in CSS, the theme or inline by the app", async () => {
    const css = await readStylesheet(join(root, "styles.css"));
    // Uses with a fallback (var(--x, ...)) are safe without a declaration.
    const used = new Set([...css.matchAll(/var\(--([A-Za-z0-9_-]+)\s*\)/g)].map((match) => match[1]));
    const defined = new Set([...css.matchAll(/--([A-Za-z0-9_-]+)\s*:/g)].map((match) => match[1]));
    // Tailwind and daisyUI register many internal custom properties via @property.
    for (const match of css.matchAll(/@property\s+--([A-Za-z0-9_-]+)/g)) defined.add(match[1]);
    for (const name of THEME_VARS) defined.add(name.slice(2));
    // These are written inline by the renderer or components at runtime.
    const runtime = new Set(["drop-indent", "zoom", "front", "pile", "index", "offset"]);
    expect([...used].filter((name) => !defined.has(name) && !runtime.has(name))).toEqual([]);
  });

  test("has light, dark, reduced-motion and touch breakpoints", async () => {
    const css = await readStylesheet(join(root, "styles.css"));
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toContain("@media (max-width: 720px)");
    expect(css).toContain("@media (max-width: 900px)");
    expect(css).toContain("@media (max-width: 1180px)");
    expect(css).toContain("--brand-cobalt");
    expect(css).toContain("--brand-sun");
  });

  test("lists every file of styles", async () => {
    const list = await readFile(join(root, "styles.css"), "utf8");
    const listed = [...list.matchAll(/"\.\/styles\/([^"]+)"/g)].map((match) => match[1]);
    expect(listed.sort()).toEqual((await readdir(join(root, "styles"))).filter((file) => file !== "tailwind.css").sort());
  });

  test("all CSS brace blocks close", async () => {
    const css = await readStylesheet(join(root, "styles.css"));
    let depth = 0;
    let minDepth = 0;
    for (const char of css) {
      if (char === "{") depth += 1;
      else if (char === "}") depth -= 1;
      minDepth = Math.min(minDepth, depth);
    }
    expect(minDepth).toBeGreaterThanOrEqual(0);
    expect(depth).toBe(0);
  });
});

describe("first-run welcome design", () => {
  test("round-trips deterministically and keeps unique ids", () => {
    const doc = welcomeDoc();
    const text = serializeDesign(doc);
    const parsed = parseDesign(text);
    expect(serializeDesign(parsed)).toBe(text);
    const ids = new Set<string>();
    let count = 0;
    const visit = (nodes: typeof doc.root): void => {
      for (const node of nodes) {
        ids.add(node.id);
        count += 1;
        visit(node.children);
      }
    };
    visit(doc.root);
    expect(ids.size).toBe(count);
    expect(doc.root.every((node) => node.type === "frame")).toBe(true);
    expect(doc.tokens.accent).toBe("#4f6bf0");
    expect(doc.tokens.sun).toBe("#f2b84b");
  });

  test("lays out and exports every welcome frame", () => {
    const doc = welcomeDoc();
    const layout = computeLayout(doc);
    let count = 0;
    const walk = (nodes: typeof doc.root): void => {
      for (const node of nodes) {
        count += 1;
        const entry = layout.get(node.id);
        expect(entry?.w).toBeGreaterThan(0);
        expect(entry?.h).toBeGreaterThan(0);
        walk(node.children);
      }
    };
    walk(doc.root);
    expect(layout.size).toBe(count);
    const image = renderMockImage(
      doc,
      doc.root.map((frame) => ({ frameId: frame.id, title: frame.name })),
    );
    expect(image.frameCount).toBe(doc.root.length);
    expect(image.svg).toContain("Midnight Drive");
    expect(image.svg).toEndWith("</svg>");
  });

  test("has no check errors on the welcome design", () => {
    const findings = designChecks(welcomeDoc());
    expect(findings.filter((finding) => finding.severity === "error")).toEqual([]);
  });
});
