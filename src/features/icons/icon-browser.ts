// The Icons tab: search the sets of Iconify, MUI's Material Icons first, and pick an icon for the design.
// The sets load late. Each one that arrives gives the catalog a new revision, which draws the tab again.

import type { IconRef } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { type IconCatalog, icons } from "../../core/icons/icons.ts";
import { MUI_SET, muiIcon } from "../../core/icons/mui-icons.ts";
import { m } from "../../paraglide/messages.js";
import { alertBox } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { glyphButton } from "../../ui/glyphs.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { browsing, PAGE, searchEverywhere } from "./icon-browser-state.ts";
import { type IconGrid, syncIconGrid } from "./icon-grid.ts";
import { type SetGrid, syncSetGrid } from "./icon-sets.ts";
import { followSearch, renderIconToolbar } from "./icon-toolbar.ts";

/** With this few hits in one set, the search offers to look in all of them. */
const FEW_RESULTS = 24;
const TOOLBAR = "icons-toolbar [&_.seg_button]:py-0.75 [&_.seg_button]:px-2 flex flex-wrap items-center gap-2 py-2.5 px-3 border-b border-b-base-300";

export interface IconBrowserHooks {
  /** Puts the icon in the design: retargets a selected icon layer or adds one. */
  onPick: (icon: IconRef) => void;
}

interface Browser {
  editor: Editor;
  catalog: IconCatalog;
  hooks: IconBrowserHooks;
  toolbar: HTMLElement;
  content: HTMLElement;
  toolbarKey: string;
  contentKey: string;
  grid: IconGrid | null;
  sets: SetGrid | null;
}

const errorNote = (source: string, message: string, retry: () => void): HTMLElement =>
  alertBox("error", `${source}: ${message}`, glyphButton("btn btn-outline btn-xs", "refresh", m.icons_retry(), m.try_again(), retry));

/** Shows a note or a placeholder in place of the icons. */
function showInstead(browser: Browser, element: HTMLElement): void {
  browser.content.replaceChildren(element);
  browser.grid = null;
  browser.sets = null;
}

function showIcons(browser: Browser, key: string, found: IconRef[]): void {
  const { editor, content, grid, catalog } = browser;
  browser.grid = syncIconGrid(editor, content, grid, { key, found }, (icon) => browser.hooks.onPick(icon), catalog);
}

/** The icons of the set that match the search; MUI icons by their MUI name, in the chosen style. */
function matchingIcons(names: string[], catalog: IconCatalog): IconRef[] {
  const { collection, variant } = browsing;
  const query = browsing.query
    .trim()
    .toLowerCase()
    .replaceAll(/[\s_]+/g, "-");
  if (collection !== MUI_SET) return names.filter((name) => name.includes(query)).map((name) => ({ set: collection, name }));
  const wanted = query.replaceAll("-", "");
  return (catalog.muiNames() ?? []).filter((name) => name.toLowerCase().includes(wanted)).map((name) => muiIcon(name, variant));
}

function showSet(browser: Browser): void {
  const { editor, content, catalog } = browser;
  const { collection, variant, query } = browsing;
  const failure = catalog.failure(collection);
  if (failure) {
    const retry = (): void => {
      catalog.clearFailure(collection);
      void catalog.loadCollection(collection);
    };
    return showInstead(browser, errorNote(collection, failure, retry));
  }
  const names = catalog.collectionNames(collection);
  if (!names) {
    const title = collection === MUI_SET ? m.icons_mui_short() : collection;
    return showInstead(browser, skeleton("icons", m.icons_loading({ set: title })));
  }
  const found = matchingIcons(names, catalog);
  showIcons(browser, `${collection}|${variant}|${query}`, found);
  content.querySelector(".icons-search-all")?.remove();
  if (found.length <= FEW_RESULTS && query.trim())
    content.append(button("btn btn-outline btn-sm icons-search-all", m.icons_search_everywhere(), () => searchEverywhere(editor)));
}

function parseIconId(id: string): IconRef[] {
  const [set, ...rest] = id.split(":");
  return set && rest.length > 0 ? [{ set, name: rest.join(":") }] : [];
}

function showSearch(browser: Browser): void {
  const { catalog } = browser;
  const { query } = browsing;
  const results = catalog.search(query, PAGE);
  if (results) return showIcons(browser, `search|${query}`, results.flatMap(parseIconId));
  const failure = catalog.searchFailure(query, PAGE);
  const retry = (): void => {
    catalog.clearSearchFailure(query, PAGE);
    void catalog.loadSearch(query, PAGE);
  };
  showInstead(browser, failure ? errorNote(m.icons_search_source(), failure, retry) : skeleton("icons", m.icons_searching({ query })));
}

function showSets(browser: Browser): void {
  const { editor, content, catalog, sets } = browser;
  const failure = catalog.failure("iconify");
  if (!failure) void catalog.loadCollections();
  const retry = (): void => {
    catalog.clearFailure("iconify");
    void catalog.loadCollections();
  };
  const note = failure ? errorNote("Iconify", failure, retry) : null;
  if (catalog.collections().length === 0) return showInstead(browser, note ?? skeleton("icon-sets", m.icons_loading_sets()));
  browser.sets = syncSetGrid(editor, content, sets, note, catalog);
}

const BROWSERS = new WeakMap<HTMLElement, Browser>();

function browserIn(container: HTMLElement, editor: Editor, hooks: IconBrowserHooks, catalog: IconCatalog): Browser {
  const known = BROWSERS.get(container);
  if (known?.editor === editor && known.catalog === catalog) return Object.assign(known, { hooks });
  const toolbar = el("div", TOOLBAR);
  const content = el("div", "flex-1 min-h-0 overflow-auto p-3");
  container.replaceChildren(toolbar, content);
  const browser: Browser = { editor, catalog, hooks, toolbar, content, toolbarKey: "", contentKey: "", grid: null, sets: null };
  BROWSERS.set(container, browser);
  return browser;
}

export function renderIconBrowser(editor: Editor, container: HTMLElement, hooks: IconBrowserHooks, catalog: IconCatalog = icons): void {
  const browser = browserIn(container, editor, hooks, catalog);
  const { collection, variant, query, limit } = browsing;

  const toolbarKey = `${variant}|${collection}|${catalog.collections().length}`;
  if (browser.toolbarKey === toolbarKey) followSearch(browser.toolbar);
  else renderIconToolbar(editor, browser.toolbar, catalog);
  browser.toolbarKey = toolbarKey;

  const contentKey = `${toolbarKey}|${query}|${limit}|${catalog.revision}`;
  if (browser.contentKey === contentKey) return;
  browser.contentKey = contentKey;
  if (collection) showSet(browser);
  else if (query.trim()) showSearch(browser);
  else showSets(browser);
}
