// The entries of the changelog, below each other by what kind of news they are.

import type { ChangelogItem, ChangelogRelease } from "../core/product/changelog.ts";
import { renderMarkdown } from "../exchange/documents/markdown.ts";
import { m } from "../paraglide/messages.js";
import { button, el } from "./dom.ts";
import { type Glyph, glyph } from "./glyphs.ts";

const KINDS: Record<string, { icon: Glyph; label: () => string }> = {
  New: { icon: "plus", label: m.news_new },
  Changed: { icon: "refresh", label: m.news_changed },
  Fixed: { icon: "check", label: m.news_fixed },
};
/** Entries of a kind that are shown at once. */
const FIRST_SHOWN = 4;

/** Links in the changelog lead to pages of the documentation, which are not open here. */
const withoutLinks = (text: string): string =>
  text.replace(/\s*\bSee (?:\[[^\]]+\]\([^)\s]+\)(?:,? and )?)+\.?/g, "").replace(/\[([^\]]+)\]\((?!https?:)[^)\s]+\)/g, "$1");

function written(tag: "strong" | "span", className: string, markdown: string): HTMLElement {
  const box = el(tag, className);
  box.innerHTML = renderMarkdown(withoutLinks(markdown)).replace(/^\s*<p>|<\/p>\s*$/g, "");
  return box;
}

function entry({ title, detail }: ChangelogItem): HTMLElement {
  const row = el("li", "whats-new-item");
  // An entry without a name of its own is called like its first sentence.
  const isNamed = detail === "" || !detail.startsWith(title);
  row.append(written("strong", "whats-new-item-title", isNamed ? title : detail));
  if (isNamed && detail) row.append(written("span", "whats-new-item-detail", detail));
  return row;
}

export function newsList({ sections }: ChangelogRelease): HTMLElement {
  const box = el("div", "whats-new-list");
  for (const { heading, items } of sections) {
    if (items.length === 0) continue;
    const kind = KINDS[heading];
    const group = el("section", "whats-new-group");
    const title = el("h3", `whats-new-badge kind-${heading.toLowerCase().replace(/\W+/g, "-")}`);
    if (kind) title.append(glyph(kind.icon));
    title.append(kind?.label() ?? heading);
    const list = el("ul");
    list.append(...items.slice(0, FIRST_SHOWN).map(entry));
    group.append(title, list);
    const rest = items.slice(FIRST_SHOWN);
    if (rest.length > 0) {
      const more = button("btn btn-ghost btn-xs whats-new-more", m.news_more({ count: String(rest.length) }), () => {
        const rows = rest.map(entry);
        list.append(...rows);
        more.remove();
        rows[0].tabIndex = -1;
        rows[0].focus();
      });
      group.append(more);
    }
    box.append(group);
  }
  return box;
}
