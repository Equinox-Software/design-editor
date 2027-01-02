// Which requirements a design covers, as a list for the command line, for agents and for print.

import type { DesignDoc } from "../design/model.ts";
import { linkable, ownItems } from "./requirements.ts";
import { type Coverage, coverageOf, groupItems, type Reference, type TrackedItem } from "./tracking.ts";

export type Shown = "all" | "open" | "designed";

export interface CoveredItem {
  ref: Reference;
  title: string;
  status: string | null;
  url: string;
  /** The layers that cover it; none when it is still open. */
  places: Coverage[];
}

export interface CoverageReport {
  /** Of the stories and requirements; epics and pages with items of their own do not count. */
  designed: number;
  total: number;
  groups: Array<{ ref: Reference | null; title: string; items: CoveredItem[] }>;
  /** References of the design that nobody knows a title for. */
  onlyInDesign: Array<{ ref: Reference; places: Coverage[] }>;
  /** Why something may be missing. */
  notes: string[];
}

export interface CoverageQuestion {
  show?: Shown;
  /** Words that all have to be in the key or title. */
  search?: string;
}

/** What is tracked elsewhere, and why some of it may be missing. */
export interface Tracked {
  items: TrackedItem[];
  notes: string[];
}

export function reportCoverage(
  doc: DesignDoc,
  tracked: Tracked = { items: [], notes: [] },
  { show = "all", search = "" }: CoverageQuestion = {},
): CoverageReport {
  const coverage = coverageOf(doc);
  const items = [...ownItems(doc), ...tracked.items];
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const isWanted = ({ ref, title }: TrackedItem): boolean =>
    (show === "all" || coverage.has(ref) === (show === "designed")) && words.every((word) => `${ref} ${title}`.toLowerCase().includes(word));
  const groups = groupItems(items, coverage).flatMap(({ head, items: members }) => {
    const own = (members.length > 0 || !head ? members : linkable([head])).filter(isWanted);
    const covered = own.map(({ ref, title, status, url }): CoveredItem => ({ ref, title, status, url, places: coverage.get(ref) ?? [] }));
    return covered.length > 0 ? [{ ref: head && (linkable([head])[0]?.ref ?? null), title: head?.title ?? "", items: covered }] : [];
  });
  const known = new Set(items.map(({ ref }) => ref));
  const counted = linkable(items).filter(({ kind }) => kind === "story" || kind === "requirement");
  return {
    designed: counted.filter(({ ref }) => coverage.has(ref)).length,
    total: counted.length,
    groups,
    onlyInDesign: show === "open" ? [] : [...coverage].filter(([ref]) => !known.has(ref)).map(([ref, places]) => ({ ref, places })),
    notes: tracked.notes,
  };
}

const placesText = (places: readonly Coverage[]): string => places.map(({ id, name }) => `#${id} ${name}`).join("; ");

/** The report as text, with at most so many requirements. */
export function coverageText({ designed, total, groups, onlyInDesign, notes }: CoverageReport, most = Infinity): string {
  let left = most;
  const lines: string[] = [];
  for (const { ref, title, items } of groups) {
    const shown = items.slice(0, left);
    if (shown.length === 0) break;
    left -= shown.length;
    lines.push("", [ref, title].filter(Boolean).join(" ") || "Without an epic");
    for (const item of shown)
      lines.push(
        `- ${item.ref}: ${item.title}${item.status ? ` [${item.status}]` : ""} -> ${item.places.length > 0 ? placesText(item.places) : "not designed"}`,
      );
  }
  if (onlyInDesign.length > 0) lines.push("", "Only known in the design", ...onlyInDesign.map(({ ref, places }) => `- ${ref} -> ${placesText(places)}`));
  const isCut = groups.reduce((sum, { items }) => sum + items.length, 0) > most;
  return [
    `${designed} of ${total} requirements are designed.`,
    ...notes,
    ...(isCut ? [`Only the first ${most} are listed: narrow it down with \`search\`.`] : []),
    ...lines,
  ].join("\n");
}
