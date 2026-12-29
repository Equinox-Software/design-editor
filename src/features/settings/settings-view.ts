// The settings page: all sections below each other, with a search and a list of
// the sections beside them.

import { m } from "../../paraglide/messages.js";
import { ask } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph } from "../../ui/glyphs.ts";
import { settingRow, type SettingsAccess } from "./settings-rows.ts";
import { codeRow, settingsSections, type Row, type Section, type SettingsSources } from "./settings-sections.ts";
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

  const search = el("input", "input settings-search");
  Object.assign(search, { type: "search", placeholder: m.settings_search(), autocomplete: "off", spellcheck: false });
  search.setAttribute("aria-label", m.settings_search());
  const searchBox = el("div", "settings-search-box");
  searchBox.append(glyph("search"), search);
  const nav = el("nav", "settings-nav");
  nav.setAttribute("aria-label", m.settings_nav());
  const sidebar = el("aside", "settings-sidebar");
  sidebar.append(searchBox, nav);
  const page = el("div", "settings-main");
  const layout = el("div", "settings-layout");
  layout.append(sidebar, page);

  const resetAll = button("btn btn-outline btn-xs", m.settings_reset_all(), () => {
    void ask(m.settings_reset_all(), m.settings_reset_all_note(), [{ id: "reset", label: m.settings_reset(), kind: "danger" }]).then((answer) => {
      if (!answer) return;
      change({ ...DEFAULT_SETTINGS });
      sync();
    });
  });
  const footer = el("footer", "settings-footer");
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
    const box = el("section", "settings-section");
    box.dataset.section = id;
    box.setAttribute("aria-labelledby", `settings-${id}`);
    const heading = el("h2", "", title);
    heading.id = `settings-${id}`;
    box.append(heading);
    if (description) box.append(el("p", "settings-intro", description));
    for (const card of cards) {
      if (card.title) box.append(el("h3", "", card.title));
      const list = el("div", "settings-card");
      list.append(...card.rows.map((row) => settingRow(row, access, sync)));
      box.append(list);
    }
    return box;
  };

  const drawEmpty = (): HTMLElement => {
    const empty = el("div", "settings-empty");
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
    const entry = button("settings-nav-btn", "", () => goTo(id));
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
