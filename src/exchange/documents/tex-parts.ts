// The pieces the parts of a printed report share: tables, notes, pills and ways to a page.

import type { ReportCover } from "./report.ts";
import { markdownToTex } from "./tex-markdown.ts";
import { tex, link } from "./tex-text.ts";
import type { ReportNote } from "./report-notes.ts";

const noteItem = (note: ReportNote): string =>
  `\\item[\\pin{${Math.trunc(Number(note.number))}}{${note.isResolved ? "muted" : "pin"}}] ${note.isResolved ? "\\color{soft}" : ""}${markdownToTex(note.text)}\\par{\\small\\color{soft}${tex(note.author)}${note.isResolved ? " · resolved" : ""}}`;

export const noteList = (notes: ReportNote[]): string => `\\begin{notes}\n${notes.map(noteItem).join("\n")}\n\\end{notes}`;

export function table(head: string[], rows: string[][], shares: number[]): string {
  const columns = shares
    .map((share, index) => `>{\\raggedright\\arraybackslash}p{\\dimexpr ${share}\\linewidth${index < shares.length - 1 ? "-2\\tabcolsep" : ""}\\relax}`)
    .join("");
  return `\\begin{longtable}{@{}${columns}@{}}\n${head.map((text) => `\\soft{${text}}`).join(" & ")} \\\\\\hline\\endhead\n${rows.map((cells) => `${cells.join(" & ")} \\\\\\hline`).join("\n")}\n\\end{longtable}`;
}

/** Long names stay plain text, as a pill cannot break. */
export const pill = (text: string, color: "state" | "change" | "start"): string =>
  text.length > 26 ? `\\textbf{${tex(text)}}` : `\\pill{${color}}{${tex(text)}}`;

/** Where screens are in the document, so that others can point there. */
export type Places = ReadonlyMap<string, number>;

export const placeOf = (screen: string, places: Places): string => {
  const index = places.get(screen);
  return index === undefined ? tex(screen) : `\\hyperref[screen:${index}]{${tex(screen)}}\\enspace{\\color{soft}\\footnotesize p.~\\pageref{screen:${index}}}`;
};

export const coverTable = (covers: ReportCover[]): string =>
  table(
    ["Key", "Title", "Status"],
    covers.map(({ key, title, status, url }) => [url ? link(url, tex(key)) : tex(key), tex(title), tex(status)]),
    [0.2, 0.6, 0.2],
  );
