import { describe, expect, test } from "bun:test";
import { highlightsOf, latestRelease, parseChangelog, releaseIsUnseen } from "../../src/core/changelog.ts";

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

  test("highlights prefer new features and stay compact", () => {
    const release = latestRelease(SAMPLE)!;
    expect(release.title).toBe("Interface polish");
    const top = highlightsOf(release, 2);
    expect(top.map((item) => item.title)).toEqual(["Feature hints", "What changed"]);
    expect(highlightsOf(release, 10)).toHaveLength(4);
    expect(highlightsOf(release, 0)).toEqual([]);
  });

  test("knows whether a release was already seen", () => {
    expect(releaseIsUnseen(null, "a")).toBe(true);
    expect(releaseIsUnseen("a", "a")).toBe(false);
    expect(parseChangelog("# Changelog")).toEqual([]);
    expect(latestRelease("")).toBeNull();
  });
});
