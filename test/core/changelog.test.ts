import { describe, expect, test } from "bun:test";
import { itemKeys, parseChangelog, unseenNews } from "../../src/core/product/changelog.ts";

const SAMPLE = `# Changelog

## 2026-12-29 · Interface polish

### New

- **Feature hints** - short tips point at a feature the first time it opens,
  and can be skipped for good.
- **What changed** - after an update a compact card lists new features.

### Changed

- **Cleaner layers panel** - rows show locks and keep the same height.

### Fixed

- Typing after a double-click keeps its focus.

## 2026-12-28 · Local sharing

### New

- **Share links** - the design travels in the link.
`;

describe("changelog parsing", () => {
  test("reads releases, sections, bold titles and wrapped details", () => {
    const releases = parseChangelog(SAMPLE);
    expect(releases.map((release) => release.id)).toEqual(["2026-12-29 · Interface polish", "2026-12-28 · Local sharing"]);
    const release = releases[0];
    expect(release).toMatchObject({ date: "2026-12-29", title: "Interface polish" });
    expect(release.sections.map((section) => section.heading)).toEqual(["New", "Changed", "Fixed"]);
    expect(release.items[0]).toEqual({
      title: "Feature hints",
      detail: "short tips point at a feature the first time it opens, and can be skipped for good.",
      section: "New",
    });
    expect(release.items[2]).toMatchObject({ title: "Cleaner layers panel", section: "Changed" });
    expect(release.items[3]).toMatchObject({ title: "Typing after a double-click keeps its focus", section: "Fixed" });
  });

  test("collects what somebody has not seen, also from several releases", () => {
    const releases = parseChangelog(SAMPLE);
    expect(unseenNews(releases, itemKeys(releases))).toBeNull();
    const known = itemKeys([{ ...releases[0], items: releases[0].items.slice(0, 1) }]);
    const news = unseenNews(releases, known)!;
    expect(news.title).toBe("Interface polish");
    expect(news.sections.map(({ heading, items }) => [heading, items.length])).toEqual([
      ["New", 2],
      ["Changed", 1],
      ["Fixed", 1],
    ]);
    expect(news.items.map(({ title }) => title).slice(0, 2)).toEqual(["What changed", "Share links"]);
    expect(parseChangelog("# Changelog")).toEqual([]);
  });
});
