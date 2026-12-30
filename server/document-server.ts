// Typesets the design as a PDF with the LaTeX of this machine, every page marked
// with the project, its version, the export date and the page number.

import { basename } from "node:path";
import { makePdf } from "../workspace/document/pdf.ts";
import { projectsRoot } from "../workspace/paths.ts";
import { findLatex } from "../workspace/tools/find.ts";
import { createRouter, onlyLocal } from "./router.ts";

interface DocumentContext {
  address: string | null;
  root: string;
  engine: string | null;
}

const route = createRouter<DocumentContext>(
  {
    // Which LaTeX there is.
    "GET /api/document": ({ engine }) => ({ engine: engine && basename(engine).replace(/\.exe$/i, "") }),
    // A form with `report` (JSON), one PNG per frame and own fonts → PDF.
    "POST /api/document": async ({ request, engine, root }) => {
      if (!engine) return Response.json({ error: "No LaTeX was found on this machine" }, { status: 501 });
      const { pdf, missing } = await makePdf(await request.formData(), engine, root, request.signal);
      return new Response(pdf, { headers: { "content-type": "application/pdf", "cache-control": "no-store", "x-slate-missing": encodeURIComponent(missing) } });
    },
  },
  { refuse: onlyLocal("Documents can only be typeset") },
);

export const handleDocumentRequest = (
  request: Request,
  { address, root = projectsRoot(), engine = findLatex() }: { address: string | null; root?: string; engine?: string | null },
): Promise<Response | null> => route(request, { address, root, engine });
