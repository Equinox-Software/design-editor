import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleDocsRequest } from "../../server/docs-server.ts";
import { docTitle, listDocs, readDoc } from "../../workspace/docs.ts";

const root = await mkdtemp(join(tmpdir(), "docs-server-"));
await mkdir(join(root, "nested"));
await writeFile(join(root, "README.md"), "# Software factory documentation\n\nIndex page.\n");
await writeFile(join(root, "zeta.md"), "# Zeta page\n");
await writeFile(join(root, "alpha.md"), "No heading here.\n");
await writeFile(join(root, "notes.txt"), "not markdown");

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("docs-server", () => {
  test("takes the title from the first heading", () => {
    expect(docTitle("# Hello\n\ntext", "fallback")).toBe("Hello");
    expect(docTitle("no heading", "fallback")).toBe("fallback");
  });

  test("lists markdown pages with README first and heading titles", async () => {
    expect(await listDocs(root)).toEqual([
      { slug: "README", title: "Software factory documentation" },
      { slug: "alpha", title: "alpha" },
      { slug: "zeta", title: "Zeta page" },
    ]);
  });

  test("reads one page and rejects unsafe or missing slugs", async () => {
    expect(await readDoc("zeta", root)).toBe("# Zeta page\n");
    expect(await readDoc("missing", root)).toBeNull();
    expect(await readDoc("../README", root)).toBeNull();
    expect(await readDoc("nested/README", root)).toBeNull();
  });

  test("serves the index and the pages over the docs API", async () => {
    const index = await handleDocsRequest("/api/docs", root);
    expect(index?.status).toBe(200);
    expect(await index?.json()).toHaveLength(3);

    const page = await handleDocsRequest("/api/docs/zeta", root);
    expect(page?.headers.get("content-type")).toContain("text/markdown");
    expect(await page?.text()).toBe("# Zeta page\n");

    expect((await handleDocsRequest("/api/docs/..%2FREADME", root))?.status).toBe(404);
    expect((await handleDocsRequest("/api/docs/missing", root))?.status).toBe(404);
  });

  test("ignores paths outside the docs API", async () => {
    expect(await handleDocsRequest("/index.html", root)).toBeNull();
    expect(await handleDocsRequest("/api/other", root)).toBeNull();
  });
});
