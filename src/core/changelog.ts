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

/** The newest release, or null when the markdown has none. */
export function latestRelease(markdown: string): ChangelogRelease | null {
  return parseChangelog(markdown)[0] ?? null;
}

const SECTION_PRIORITY: Record<string, number> = { New: 0, Changed: 1, Fixed: 2 };

/** The most useful items of one release, new features first, capped for a compact card. */
export function highlightsOf(release: ChangelogRelease, limit = 6): ChangelogItem[] {
  const ordered = [...release.items].sort((a, b) => (SECTION_PRIORITY[a.section] ?? 9) - (SECTION_PRIORITY[b.section] ?? 9));
  return ordered.slice(0, Math.max(0, limit));
}

/** True while this release is different from the one the browser remembers. */
export function releaseIsUnseen(seen: string | null, releaseId: string): boolean {
  return seen !== releaseId;
}
