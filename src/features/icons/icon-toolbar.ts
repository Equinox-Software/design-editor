// The bar of the Icons tab: which set, the search and the style of MUI's icons.

import type { Editor } from "../../core/editing/state.ts";
import type { IconCatalog } from "../../core/icons/icons.ts";
import { MUI_SET, MUI_VARIANT_LABELS, MUI_VARIANTS } from "../../core/icons/mui-icons.ts";
import { m } from "../../paraglide/messages.js";
import { SEGMENTS } from "../../ui/classes.ts";
import { button, el, option } from "../../ui/dom.ts";
import { browsing, chooseSet, chooseVariant, searchFor } from "./icon-browser-state.ts";

const TYPING_PAUSE = 200;

function setSelect(editor: Editor, catalog: IconCatalog): HTMLElement {
  const select = el("select", "select select-sm icons-set-select max-w-60");
  select.setAttribute("aria-label", m.icons_set());
  const others = catalog.collections().filter(({ prefix }) => prefix !== MUI_SET);
  select.append(option(MUI_SET, m.icons_mui()), option("", m.icons_all_sets()), ...others.map(({ prefix, name }) => option(prefix, `${name} (${prefix})`)));
  if (![...select.options].some(({ value }) => value === browsing.collection)) select.append(option(browsing.collection));
  select.value = browsing.collection;
  select.addEventListener("change", () => chooseSet(editor, select.value));
  return select;
}

function searchPlaceholder(): string {
  if (browsing.collection === MUI_SET) return m.icons_search_mui();
  return browsing.collection ? m.icons_search_set({ set: browsing.collection }) : m.icons_search_all();
}

function searchField(editor: Editor): HTMLElement {
  const search = el("input", "input input-sm icons-search flex-1 pointer-coarse:text-lg pointer-coarse:leading-5.5");
  Object.assign(search, { type: "search", placeholder: searchPlaceholder(), value: browsing.query });
  search.setAttribute("aria-label", m.icons_search());
  let timer = 0;
  search.addEventListener("input", () => {
    searchFor(search.value);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => editor.emit(), TYPING_PAUSE);
  });
  return search;
}

function variantButtons(editor: Editor): HTMLElement {
  const variants = el("div", SEGMENTS);
  for (const variant of MUI_VARIANTS) {
    variants.append(button(browsing.variant === variant ? "active" : "", MUI_VARIANT_LABELS[variant], () => chooseVariant(editor, variant)));
  }
  return variants;
}

const searchIn = (toolbar: HTMLElement): HTMLInputElement | null => toolbar.querySelector(".icons-search");

export function renderIconToolbar(editor: Editor, toolbar: HTMLElement, catalog: IconCatalog): void {
  void catalog.loadCollections();
  const wasTyping = searchIn(toolbar) !== null && document.activeElement === searchIn(toolbar);
  toolbar.replaceChildren(setSelect(editor, catalog), searchField(editor), ...(browsing.collection === MUI_SET ? [variantButtons(editor)] : []));
  if (wasTyping) searchIn(toolbar)?.focus();
}

/** Shows a search that was set from elsewhere, but never replaces what somebody is typing. */
export function followSearch(toolbar: HTMLElement): void {
  const search = searchIn(toolbar);
  if (search && document.activeElement !== search && search.value !== browsing.query) search.value = browsing.query;
}
