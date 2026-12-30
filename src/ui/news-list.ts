// The entries of the changelog, below each other by what kind of news they are.

import type { ChangelogItem, ChangelogRelease } from "../core/product/changelog.ts";
import { renderMarkdown } from "../exchange/documents/markdown.ts";
import { m } from "../paraglide/messages.js";
import type { Dialog } from "./dialog.ts";
import { button, el } from "./dom.ts";
import { type Glyph, glyph } from "./glyphs.ts";

const KINDS: Record<string, { icon: Glyph; label: () => string; tone: string }> = {
  New: { icon: "prettify", label: m.news_new, tone: "[--tone:var(--accent)]" },
  Changed: { icon: "refresh", label: m.news_changed, tone: "[--tone:var(--info)]" },
  Fixed: { icon: "check", label: m.news_fixed, tone: "[--tone:var(--success)]" },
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
  const row = el(
    "li",
    "whats-new-item flex flex-col gap-0.5 outline-none [&_code]:py-px [&_code]:px-1 [&_code]:rounded-sm [&_code]:bg-base-100 [&_code]:text-[0.92em]",
  );
  // An entry without a name of its own is called like its first sentence.
  const isNamed = detail === "" || !detail.startsWith(title);
  row.append(written("strong", "whats-new-item-title text-base leading-[1.35]", isNamed ? title : detail));
  if (isNamed && detail) row.append(written("span", "block text-muted text-base leading-[1.5] [&::first-letter]:uppercase", detail));
  return row;
}

/** Gives the top of a dialog the colors of the news, with a line above or below the title. */
export function colorHead({ head, title }: Dialog, line: string): void {
  head.classList.remove("items-center", "pb-2.5");
  head.classList.add(
    "pb-4",
    "mb-3",
    "border-b",
    "border-b-hairline",
    "bg-[radial-gradient(120%_160%_at_0%_0%,color-mix(in_oklab,var(--accent)_30%,transparent),transparent_60%),radial-gradient(90%_160%_at_100%_0%,color-mix(in_oklab,var(--brand-sun)_38%,transparent),transparent_65%),radial-gradient(90%_140%_at_70%_100%,color-mix(in_oklab,var(--success)_22%,transparent),transparent_70%)]",
  );
  const badge = el("span", "grid place-items-center flex-none size-10 rounded-xl bg-primary text-primary-content shadow-island [&_svg]:size-5");
  badge.append(glyph("prettify"));
  const words = el("div", "flex-1 min-w-0");
  title.before(badge, words);
  words.append(title, el("p", "m-0 mt-0.5 text-sm text-base-content", line));
}

export function newsList({ sections }: ChangelogRelease): HTMLElement {
  const box = el("div", "flex flex-col gap-3");
  for (const { heading, items } of sections) {
    if (items.length === 0) continue;
    const kind = KINDS[heading];
    const group = el(
      "section",
      `p-3.5 rounded-xl bg-[color-mix(in_oklab,var(--tone)_9%,var(--surface))] motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:delay-(--delay) starting:opacity-0 motion-safe:starting:translate-y-2 ${kind?.tone ?? "[--tone:var(--muted)]"}`,
    );
    group.style.setProperty("--delay", `${box.childElementCount * 70}ms`);
    const title = el("h3", "whats-new-badge inline-flex items-center gap-2 m-0 mb-2.5 text-base font-bold text-(color:--tone) [&_svg]:size-3.5");
    if (kind) title.append(glyph(kind.icon));
    title.append(kind?.label() ?? heading);
    const list = el("ul", "flex flex-col gap-3 m-0 p-0 list-none");
    list.append(...items.slice(0, FIRST_SHOWN).map(entry));
    group.append(title, list);
    const rest = items.slice(FIRST_SHOWN);
    if (rest.length > 0) {
      const more = button("btn btn-ghost btn-xs mt-2 -ml-2", m.news_more({ count: String(rest.length) }), () => {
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
