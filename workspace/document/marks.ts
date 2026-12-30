// What stands on every page of a PDF: the project, its version and the export date.

import { parseDesign } from "../../src/core/format/parse.ts";
import { serializeDesign } from "../../src/core/format/serialize.ts";
import { projectFileAt, projectHistory } from "../versions/history.ts";
import type { MapArea } from "../../src/exchange/diagrams/screen-map-picture.ts";
import type { PageMarks, PrintReport } from "../../src/exchange/documents/print-report.ts";

export interface DocumentRequest {
  report: PrintReport;
  /** Where the design is kept; null for one that is only in the browser. */
  source: { project: string; path: string } | null;
  /** The design as text, to tell whether it is still the saved version. */
  text: string;
  /** Sizes of the pictures sent along, by the name of their field. */
  pictures: Record<string, { w: number; h: number; areas?: MapArea[] }>;
}

/** The design as Slate writes it, so that only its content counts. */
function canonical(text: string): string {
  try {
    return serializeDesign(parseDesign(text));
  } catch {
    return text;
  }
}

export async function pageMarks({ source, report, text }: DocumentRequest, root: string, now = new Date()): Promise<PageMarks> {
  const exported = now.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(" at ", ", ");
  const unsaved = { project: source?.project ?? report.title, version: "unsaved", versionNote: "", exported };
  if (!source) return unsaved;
  const [entry] = await projectHistory(root, source.project, source.path, 1);
  if (!entry) return unsaved;
  const saved = await projectFileAt(root, source.project, entry.hash, source.path).catch(() => null);
  const isSaved = saved !== null && canonical(saved) === canonical(text);
  const day = new Date(entry.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return {
    ...unsaved,
    version: `${entry.short}${isSaved ? "" : " + changes"}`,
    versionNote: `${entry.subject}, ${day}${isSaved ? "" : ", with changes that are not saved"}`,
  };
}
