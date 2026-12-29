// Serves the repository's Markdown documentation to the design editor's Docs
// tab: GET /api/docs lists the pages, GET /api/docs/<slug> returns one page.
// Slugs are restricted to [a-z0-9-], so requests can only read files inside the
// docs directory.

import { join, resolve } from "node:path";
import { embeddedDir, embeddedText } from "../workspace/assets.ts";

export const DOCS_DIR = resolve(import.meta.dir, "../docs");

const SLUG = /^[a-z0-9][a-z0-9-]*$/i;

export interface DocEntry {
  slug: string;
  title: string;
}

/** First level-1 heading of a Markdown document, else the fallback title. */
export function docTitle(markdown: string, fallback: string): string {
  const heading = markdown.match(/^#\s+(.+)$/m);
  return heading ? heading[1].trim() : fallback;
}

/** Every page in the docs directory: README first, then alphabetical. */
export async function listDocs(root: string = DOCS_DIR): Promise<DocEntry[]> {
  if (root === DOCS_DIR) {
    const names = embeddedDir("docs").filter((name) => name.endsWith(".md"));
    if (names.length > 0) {
      const embedded: DocEntry[] = [];
      for (const name of names) {
        const slug = name.replace(/\.md$/, "");
        const title = docTitle((await embeddedText(`docs/${name}`)) ?? "", slug);
        embedded.push({ slug, title });
      }
      return embedded.sort((a, b) => (a.slug === "README" ? -1 : b.slug === "README" ? 1 : a.slug.localeCompare(b.slug)));
    }
  }
  const entries: DocEntry[] = [];
  const glob = new Bun.Glob("*.md");
  for await (const file of glob.scan(root)) {
    const slug = file.replace(/\.md$/, "");
    const title = docTitle(await Bun.file(join(root, file)).text(), slug);
    entries.push({ slug, title });
  }
  return entries.sort((a, b) =>
    a.slug === "README" ? -1 : b.slug === "README" ? 1 : a.slug.localeCompare(b.slug)
  );
}

/** Markdown of one page, or null for an unknown or unsafe slug. */
export async function readDoc(slug: string, root: string = DOCS_DIR): Promise<string | null> {
  if (!SLUG.test(slug)) return null;
  if (root === DOCS_DIR) {
    const embedded = await embeddedText(`docs/${slug}.md`);
    if (embedded !== null) return embedded;
  }
  const file = Bun.file(join(root, `${slug}.md`));
  return (await file.exists()) ? await file.text() : null;
}

/** Handles the docs API paths; returns null when the path is not ours. */
export async function handleDocsRequest(
  pathname: string,
  root: string = DOCS_DIR
): Promise<Response | null> {
  if (pathname === "/api/docs") return Response.json(await listDocs(root));

  const match = pathname.match(/^\/api\/docs\/([^/]+)$/);
  if (!match) return null;

  const markdown = await readDoc(decodeURIComponent(match[1]), root);
  if (markdown === null) return new Response("Not found", { status: 404 });
  return new Response(markdown, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}
