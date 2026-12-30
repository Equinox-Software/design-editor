// Reads the changelog Markdown into releases and highlights, so the editor can
// show a compact "what changed" card after an update. Pure data, no DOM.

export interface ChangelogItem {
  title: string;
  detail: string;
  section: string;
}

export interface ChangelogSection {
  heading: string;
  items: ChangelogItem[];
}

export interface ChangelogRelease {
  /** Stable id for remembering which release was already seen. */
  id: string;
  date: string;
  title: string;
  sections: ChangelogSection[];
  items: ChangelogItem[];
}

const RELEASE = /^##\s+(.+?)\s*$/;
const SECTION = /^###\s+(.+?)\s*$/;
const BULLET = /^-\s+(.*)$/;
const BOLD = /^\*\*(.+?)\*\*\s*(?:[-–—:]\s*)?(.*)$/;

/** Parses all `## date · title` releases from docs/changelog.md. */
export function parseChangelog(markdown: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = [];
  let release: ChangelogRelease | null = null;
  let section: ChangelogSection | null = null;
  let item: ChangelogItem | null = null;
  const flushItem = (): void => {
    if (!item || !section) {
      item = null;
      return;
    }
    item.detail = item.detail.trim();
    const title = item.title.trim();
    if (title || item.detail) {
      if (!title) item.title = item.detail.split(/[.!?]/)[0].slice(0, 64);
      section.items.push(item);
      release?.items.push(item);
    }
    item = null;
  };
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const releaseMatch = RELEASE.exec(line);
    if (releaseMatch) {
      flushItem();
      const heading = releaseMatch[1].trim();
      const [date, ...rest] = heading.split(" · ");
      const title = rest.join(" · ").trim() || heading;
      release = { id: heading, date: date.trim(), title, sections: [], items: [] };
      releases.push(release);
      section = null;
      continue;
    }
    if (!release) continue;
    const sectionMatch = SECTION.exec(line);
    if (sectionMatch) {
      flushItem();
      section = { heading: sectionMatch[1].trim(), items: [] };
      release.sections.push(section);
      continue;
    }
    if (!section) continue;
    const bullet = BULLET.exec(line);
    if (bullet) {
      flushItem();
      const body = bullet[1].trim();
      const bold = BOLD.exec(body);
      item = bold ? { title: bold[1].trim(), detail: bold[2].trim(), section: section.heading } : { title: "", detail: body, section: section.heading };
      continue;
    }
    if (item && line.trim() !== "") {
      item.detail = `${item.detail} ${line.trim()}`.trim();
      continue;
    }
    if (line.trim() === "") flushItem();
  }
  flushItem();
  return releases;
}

const SECTION_ORDER = ["New", "Changed", "Fixed"];
const placeOf = (heading: string): number => (SECTION_ORDER.includes(heading) ? SECTION_ORDER.indexOf(heading) : SECTION_ORDER.length);

/** Short enough to remember all of them: FNV-1a of the title. */
function keyOf({ title }: ChangelogItem): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < title.length; index += 1) hash = Math.imul(hash ^ title.charCodeAt(index), 0x01000193);
  return (hash >>> 0).toString(36);
}

export const itemKeys = (releases: readonly ChangelogRelease[]): Set<string> => new Set(releases.flatMap(({ items }) => items.map(keyOf)));

/**
 * What is new to somebody who knows some items, as one release under the name of
 * the newest: items are added to the release of a day for as long as it lasts.
 */
export function unseenNews(releases: readonly ChangelogRelease[], known: ReadonlySet<string>): ChangelogRelease | null {
  const fresh = releases.filter(({ items }) => items.some((item) => !known.has(keyOf(item))));
  if (fresh.length === 0) return null;
  const items = fresh.flatMap((release) => release.items.filter((item) => !known.has(keyOf(item))));
  const headings = [...new Set(items.map(({ section }) => section))].sort((a, b) => placeOf(a) - placeOf(b));
  const sections = headings.map((heading) => ({ heading, items: items.filter(({ section }) => section === heading) }));
  return { id: fresh[0].id, date: fresh[0].date, title: fresh[0].title, sections, items: sections.flatMap((section) => section.items) };
}
