// The part of a printed report that tells which requirements are designed, and where.

import type { CoveredItem, CoverageReport } from "../../core/flow/coverage-report.ts";
import { type Places, placeOf, table } from "./tex-parts.ts";
import { link, tex } from "./tex-text.ts";

/** Screens are listed by their name; a state of one is on the same page. */
const screenOf = (screen: string): string => screen.split(" · ")[0];

function placesPart({ places }: CoveredItem, pages: Places): string {
  if (places.length === 0) return "\\textbf{not designed}";
  return [...new Set(places.map(({ screen }) => screenOf(screen)))].map((screen) => placeOf(screen, pages)).join("\\newline ");
}

export function coveragePart({ designed, total, groups, notes }: CoverageReport, pages: Places): string {
  const tables = groups.map(({ ref, title, items }) => {
    const rows = items.map((item) => [
      item.url ? link(item.url, tex(item.ref)) : tex(item.ref),
      tex(item.title),
      tex(item.status ?? ""),
      placesPart(item, pages),
    ]);
    const heading = [ref, title].filter(Boolean).join(" ") || "Without an epic";
    return `\\subsection*{${tex(heading)}}\n${table(["Key", "Title", "Status", "Designed on"], rows, [0.16, 0.42, 0.14, 0.28])}`;
  });
  return `\\clearpage\\section{Requirements}\n${designed} of ${total} requirements are designed.\n\n${notes.map((note) => `{\\small\\soft{${tex(note)}}\\par}\n`).join("")}${tables.join("\n\n")}`;
}
