// The settings page: all sections below each other, with a search and a list of
// the sections beside them.

import { m } from "../../paraglide/messages.js";
import { ask } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph } from "../../ui/glyphs.ts";
import { settingRow, type SettingsAccess } from "./settings-rows.ts";
import type { Row, Section, SettingsSources } from "./settings-model.ts";
import { codeRow, settingsSections } from "./settings-sections.ts";
import { DEFAULT_SETTINGS, readSettings, type Settings } from "./settings.ts";

export interface SettingsView {
  render(): void;
  /** Puts the focus on the section in view. */
  focus(): void;
  /** Fills the theme panel's part about screens drawn from code. */
  renderCode(container: HTMLElement): void;
}

/** A section counts as in view once its title is this close to the top. */
const NEAR_TOP = 90;

const matches = (row: Row, section: Section, title: string | undefined, words: string[]): boolean => {
  const text = [row.label, row.hint, section.title, title].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
};

/** The sections with only what the search is about. */
function filtered(sections: Section[], query: string): Section[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return sections;
  return sections
    .map((section) => ({
      ...section,
      cards: section.cards
        .map((card) => ({ ...card, rows: card.rows.filter((row) => matches(row, section, card.title, words)) }))
        .filter((card) => card.rows.length > 0),
    }))
    .filter((section) => section.cards.length > 0);
}

export function createSettingsView(
  container: HTMLElement,
  read: () => Settings,
  change: (settings: Settings) => void,
  sources: SettingsSources = {},
): SettingsView {
  const access: SettingsAccess = { read, set: (values) => change(readSettings({ ...read(), ...values })) };
  let current = "";
  /** Where the page was scrolled to for a chosen section, which may be too short to reach the top. */
  let chosenTop = -1;

  const search = el("input", "input settings-search w-full py-1.75 pr-2 pl-7.75 border border-base-300 rounded-lg bg-base-200 text-base-content text-base");
  Object.assign(search, { type: "search", placeholder: m.settings_search(), autocomplete: "off", spellcheck: false });
  search.setAttribute("aria-label", m.settings_search());
  const searchBox = el(
    "div",
    "relative [&_.glyph]:z-1 [&_.glyph]:absolute [&_.glyph]:top-1/2 [&_.glyph]:left-2.5 [&_.glyph]:size-3.5 [&_.glyph]:text-muted [&_.glyph]:pointer-events-none [&_.glyph]:[translate:0_-50%]",
  );
  searchBox.append(glyph("search"), search);
  const nav = el("nav", "flex flex-col gap-0.5 max-sm:flex-row max-sm:-m-0.75 max-sm:p-0.75 max-sm:overflow-x-auto max-sm:[scrollbar-width:none]");
  nav.setAttribute("aria-label", m.settings_nav());
  const sidebar = el(
    "aside",
    "settings-sidebar flex flex-col gap-3 py-4 px-3 border-r border-r-base-300 overflow-auto max-sm:gap-2 max-sm:pt-2.5 max-sm:pb-2 max-sm:px-3 max-sm:border-r-0 max-sm:border-b max-sm:border-b-base-300",
  );
  sidebar.append(searchBox, nav);
  const page = el("div", "relative min-w-0 pt-0 pb-7 px-8 overflow-auto max-sm:pt-0 max-sm:pb-5 max-sm:px-3.5");
  const layout = el("div", "grid grid-cols-[216px_minmax(0,1fr)] h-full max-sm:grid-cols-1 max-sm:grid-rows-[auto_minmax(0,1fr)]");
  layout.append(sidebar, page);

  const resetAll = button("btn btn-outline btn-xs", m.settings_reset_all(), () => {
    void ask(m.settings_reset_all(), m.settings_reset_all_note(), [{ id: "reset", label: m.settings_reset(), kind: "danger" }]).then((answer) => {
      if (!answer) return;
      change({ ...DEFAULT_SETTINGS });
      sync();
    });
  });
  const footer = el("footer", "flex items-center justify-between flex-wrap gap-3 mt-7 text-muted text-sm");
  footer.append(el("span", "", m.settings_saved_note()), resetAll);

  const sync = (): void => {
    for (const row of page.querySelectorAll(".settings-row")) row.dispatchEvent(new Event("settings-sync"));
    const settings = read();
    resetAll.disabled = Object.entries(DEFAULT_SETTINGS).every(([key, value]) => settings[key as keyof Settings] === value);
  };

  const navButtons = (): HTMLButtonElement[] => [...nav.querySelectorAll("button")];

  const mark = (id: string): void => {
    current = id;
    for (const entry of navButtons()) {
      if (entry.dataset.target === id) entry.setAttribute("aria-current", "true");
      else entry.removeAttribute("aria-current");
    }
  };

  const goTo = (id: string): void => {
    page.scrollTop = page.querySelector<HTMLElement>(`[data-section="${id}"]`)!.offsetTop;
    chosenTop = page.scrollTop;
    mark(id);
  };

  const drawSection = ({ id, title, description, cards }: Section): HTMLElement => {
    const box = el(
      "section",
      "settings-section pt-6.5 [&_h2]:m-0 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:tracking-[-0.015em] [&_h3]:mt-4.5 [&_h3]:mb-0 [&_h3]:mx-0 [&_h3]:text-base [&_h3]:font-semibold",
    );
    box.dataset.section = id;
    box.setAttribute("aria-labelledby", `settings-${id}`);
    const heading = el("h2", "", title);
    heading.id = `settings-${id}`;
    box.append(heading);
    if (description) box.append(el("p", "mt-0.75 mb-0 mx-0 text-muted text-base leading-[1.5]", description));
    for (const card of cards) {
      if (card.title) box.append(el("h3", "", card.title));
      const list = el(
        "div",
        "settings-card mt-3 border border-base-300 rounded-xl overflow-hidden [h3+&]:mt-1.75 [&_.settings-row]:gap-6 [&_.settings-row]:w-full [&_.settings-row]:min-h-12.5 [&_.settings-row]:py-2.25 [&_.settings-row]:px-4 [&_.settings-row]:text-base [&_.settings-row.wide]:flex-col [&_.settings-row.wide]:items-stretch [&_.settings-row.wide]:gap-2 [&_.settings-row.wide]:py-3 max-sm:[&_.settings-row:is(.wide,.settings-link)]:flex-nowrap max-sm:[&_.settings-row]:flex-wrap max-sm:[&_.settings-row]:gap-y-2 max-sm:[&_.settings-row]:gap-x-3.5 max-sm:[&_.settings-row]:px-3",
      );
      list.append(...card.rows.map((row) => settingRow(row, access, sync)));
      box.append(list);
    }
    return box;
  };

  const drawEmpty = (): HTMLElement => {
    const empty = el("div", "settings-empty flex flex-col items-center gap-2.5 py-18 px-0 text-muted text-base [&_p]:m-0");
    empty.setAttribute("role", "status");
    empty.append(
      el("p", "", m.settings_search_none({ query: search.value.trim() })),
      button("btn btn-outline btn-xs", m.settings_search_clear(), () => {
        clearSearch();
        search.focus();
      }),
    );
    return empty;
  };

  const drawNavButton = ({ id, title, glyph: name }: Section): HTMLElement => {
    const entry = button(
      "settings-nav-btn flex items-center gap-2.5 py-2 px-2.5 rounded-lg bg-transparent text-muted text-base text-left [&_.glyph]:flex-none [&_.glyph]:size-4 [&_span]:min-w-0 [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap hover:bg-base-200 hover:text-base-content [&[aria-current]]:bg-primary-soft [&[aria-current]]:text-primary [&[aria-current]]:font-semibold max-sm:flex-none max-sm:py-1.75 max-sm:px-2.5 control-motion press",
      "",
      () => goTo(id),
    );
    entry.dataset.target = id;
    entry.append(glyph(name), el("span", "", title));
    return entry;
  };

  const render = (): void => {
    const { scrollTop } = page;
    const focused = container.contains(document.activeElement) ? document.activeElement!.getAttribute("aria-label") : null;
    const sections = filtered(settingsSections(sources), search.value);
    nav.replaceChildren(...sections.map(drawNavButton));
    page.replaceChildren(...(sections.length > 0 ? sections.map(drawSection) : [drawEmpty()]));
    if (!search.value.trim()) page.append(footer);
    if (!layout.isConnected) container.replaceChildren(layout);
    page.scrollTop = scrollTop;
    const isAtStart = page.scrollTop === 0 && chosenTop < 0;
    const isThere = !isAtStart && sections.some(({ id }) => id === current);
    mark(isThere ? current : (sections[0]?.id ?? current));
    sync();
    if (focused && !container.contains(document.activeElement)) container.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focused)}"]`)?.focus();
  };

  const clearSearch = (): void => {
    search.value = "";
    render();
  };

  search.addEventListener("input", () => {
    page.scrollTop = 0;
    current = "";
    render();
  });
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !search.value) return;
    event.preventDefault();
    event.stopPropagation();
    clearSearch();
  });
  page.addEventListener("scroll", () => {
    if (Math.abs(page.scrollTop - chosenTop) < 1) return;
    chosenTop = -1;
    const sections = [...page.querySelectorAll<HTMLElement>("[data-section]")];
    const isAtEnd = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 1;
    const seen = isAtEnd ? sections.at(-1) : (sections.findLast((section) => section.offsetTop - page.scrollTop <= NEAR_TOP) ?? sections[0]);
    if (seen) mark(seen.dataset.section!);
  });
  nav.addEventListener("keydown", (event) => {
    const entries = navButtons();
    const index = entries.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: entries.length - 1 }[event.key];
    if (next === undefined || index < 0) return;
    event.preventDefault();
    entries.at(next % entries.length)!.focus();
  });

  return {
    render,
    focus: () => nav.querySelector<HTMLElement>("[aria-current]")?.focus({ preventScroll: true }),
    renderCode: (target) => target.replaceChildren(settingRow(codeRow(), access, () => {})),
  };
}
