// Serves the repository's Markdown documentation to the design editor's Docs
// tab: GET /api/docs lists the pages, GET /api/docs/<slug> returns one page.
// Slugs are restricted to [a-z0-9-], so requests can only read files inside the
// docs directory.

import { DOCS_DIR, listDocs, readDoc } from "../workspace/docs.ts";

/** Handles the docs API paths; returns null when the path is not ours. */
export async function handleDocsRequest(pathname: string, root: string = DOCS_DIR): Promise<Response | null> {
  if (pathname === "/api/docs") return Response.json(await listDocs(root));

  const match = pathname.match(/^\/api\/docs\/([^/]+)$/);
  if (!match) return null;

  const markdown = await readDoc(decodeURIComponent(match[1]), root);
  if (markdown === null) return new Response("Not found", { status: 404 });
  return new Response(markdown, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}
