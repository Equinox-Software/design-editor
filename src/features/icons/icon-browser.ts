// The Icons tab: browse and search Iconify's sets - MUI's Material Icons
// first - and hand the picked icon to the editor. The sets load
// asynchronously; every load bumps the catalog revision, which is part of this
// view's cache key, so the grid fills in as data arrives.

import { el } from "../../ui/dom.ts";
import { alertBox } from "../../ui/alert.ts";
import type { IconRef } from "../../core/model.ts";
import type { Editor } from "../../core/state.ts";
import { iconLabel, icons, type IconCatalog, type IconifyCollection } from "../../core/icons.ts";
import { isMuiVariant, MUI_SET, MUI_VARIANTS, MUI_VARIANT_LABELS, muiIcon, muiNameOf, type MuiVariant } from "../../core/mui-icons.ts";
import { skeleton } from "../../ui/skeleton.ts";
import { safeLocalStorage } from "../../platform/design-storage.ts";
import { glyphButton } from "../../ui/glyphs.ts";

const MUI_TITLE = "MUI icons (Material)";
const SVG_NS = "http://www.w3.org/2000/svg";
const PAGE = 120;
/** With this few hits in one set, the search offers to look in all of them. */
const FEW_RESULTS = 24;
const STORAGE_KEY = "slate.icons";

interface BrowserState {
  query: string;
  /** Style of the MUI icons on show. */
  variant: MuiVariant;
  /** Prefix of the set on show; empty for all of them. */
  collection: string;
  limit: number;
}

export interface IconBrowserHooks {
  /** Puts the icon in the design: retargets a selected icon layer or adds one. */
  onPick: (ref: IconRef) => void;
}

const state: BrowserState = { query: "", variant: "filled", collection: MUI_SET, limit: PAGE };

function storage() {
  return safeLocalStorage();
}

/** Restores the last collection and style (the query stays empty). */
export function loadIconBrowserState(): void {
  try {
    const saved = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? "null") as Partial<BrowserState> | null;
    if (!saved) return;
    if (isMuiVariant(saved.variant)) state.variant = saved.variant;
    if (typeof saved.collection === "string") state.collection = saved.collection;
  } catch {
    // A broken setting just means the defaults.
  }
}

function saveIconBrowserState(): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify({ variant: state.variant, collection: state.collection }));
  } catch {
    // Storage may be full or unavailable; the choice still applies this session.
  }
}

/** Points the browser at a reference, e.g. from the inspector. */
export function showIconInBrowser(ref: IconRef): void {
  const mui = muiNameOf(ref);
  state.collection = ref.set;
  state.query = mui?.name ?? ref.name;
  if (mui) state.variant = mui.variant;
  state.limit = PAGE;
}

function svgFor(ref: IconRef, catalog: IconCatalog): SVGElement {
  const svg = document.createElementNS(SVG_NS, "svg") as SVGElement;
  svg.setAttribute("aria-hidden", "true");
  const glyph = catalog.glyph(ref);
  svg.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
  if (glyph) svg.innerHTML = glyph.body;
  return svg;
}

function updateIconCell(button: HTMLButtonElement, ref: IconRef, catalog: IconCatalog): void {
  const glyph = catalog.glyph(ref);
  const svg = button.querySelector("svg");
  if (svg) {
    svg.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
    svg.innerHTML = glyph ? glyph.body : "";
  }
  button.classList.toggle("pending", !glyph);
}

function iconCell(ref: IconRef, hooks: IconBrowserHooks, catalog: IconCatalog): HTMLButtonElement {
  const button = el("button", "icon-cell");
  button.type = "button";
  button.title = iconLabel(ref);
  button.setAttribute("aria-label", iconLabel(ref));
  if (!catalog.glyph(ref)) button.classList.add("pending");
  button.appendChild(svgFor(ref, catalog));
  button.addEventListener("click", () => hooks.onPick(ref));
  return button;
}

function errorNote(source: string, message: string, retry: () => void): HTMLElement {
  return alertBox("error", `${source}: ${message}`, glyphButton("btn btn-outline btn-xs", "refresh", "Retry", "Try again", retry));
}

function moreButton(editor: Editor, hidden: number): HTMLButtonElement {
  const button = el("button", "btn btn-outline btn-sm icons-more");
  button.type = "button";
  button.textContent = `Show ${Math.min(PAGE, hidden)} more`;
  button.addEventListener("click", () => {
    state.limit += PAGE;
    editor.emit();
  });
  return button;
}

// ------------------------------------------------------------ toolbar

function optionFor(value: string, label = value): HTMLOptionElement {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function renderToolbar(editor: Editor, toolbar: HTMLElement, catalog: IconCatalog): void {
  toolbar.replaceChildren();

  void catalog.loadCollections();
  const select = document.createElement("select");
  select.className = "select select-sm icons-set-select";
  select.setAttribute("aria-label", "Icon set");
  select.append(optionFor(MUI_SET, MUI_TITLE), optionFor("", "All Iconify sets"));
  for (const collection of catalog.collections()) {
    if (collection.prefix !== MUI_SET) select.append(optionFor(collection.prefix, `${collection.name} (${collection.prefix})`));
  }
  if (![...select.options].some((option) => option.value === state.collection)) select.append(optionFor(state.collection));
  select.value = state.collection;
  select.addEventListener("change", () => {
    state.collection = select.value;
    state.limit = PAGE;
    saveIconBrowserState();
    editor.emit();
  });
  toolbar.appendChild(select);

  const search = document.createElement("input");
  search.type = "search";
  search.className = "input input-sm icons-search";
  search.placeholder = state.collection === MUI_SET ? "Search MUI icons" : state.collection ? `Search ${state.collection}` : "Search all sets";
  search.setAttribute("aria-label", "Search icons");
  search.value = state.query;
  let timer = 0;
  search.addEventListener("input", () => {
    state.query = search.value;
    state.limit = PAGE;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => editor.emit(), 200);
  });
  toolbar.appendChild(search);

  if (state.collection !== MUI_SET) return;
  const variants = el("div", "seg");
  for (const variant of MUI_VARIANTS) {
    const button = el("button", state.variant === variant ? "active" : "");
    button.type = "button";
    button.textContent = MUI_VARIANT_LABELS[variant];
    button.addEventListener("click", () => {
      state.variant = variant;
      saveIconBrowserState();
      editor.emit();
    });
    variants.appendChild(button);
  }
  toolbar.appendChild(variants);
}

// ------------------------------------------------------------ content

interface GridState {
  key: string;
  grid: HTMLElement;
  cells: HTMLButtonElement[];
  refs: IconRef[];
  total: number;
  more: HTMLButtonElement | null;
}

function fillMoreButton(button: HTMLButtonElement, hidden: number): void {
  button.textContent = `Show ${Math.min(PAGE, hidden)} more`;
}

/** Appends only the new chunk of cells when `limit` grows, and refreshes glyphs in place. */
function syncIconGrid(
  editor: Editor,
  content: HTMLElement,
  parts: BrowserParts,
  key: string,
  wantedRefs: IconRef[],
  hooks: IconBrowserHooks,
  catalog: IconCatalog,
): void {
  const wanted = Math.min(state.limit, wantedRefs.length);
  let grid = parts.grid?.key === key && parts.grid.grid.parentElement === content ? parts.grid : null;
  if (!grid || grid.total !== wantedRefs.length) {
    content.replaceChildren();
    const element = el("div", "icon-grid");
    const refs: IconRef[] = [];
    const cells: HTMLButtonElement[] = [];
    for (let index = 0; index < wanted; index += 1) {
      const ref = wantedRefs[index];
      const cell = iconCell(ref, hooks, catalog);
      refs.push(ref);
      cells.push(cell);
      element.appendChild(cell);
    }
    content.appendChild(element);
    let more: HTMLButtonElement | null = null;
    if (wantedRefs.length > wanted) {
      more = moreButton(editor, wantedRefs.length - wanted);
      content.appendChild(more);
    }
    grid = { key, grid: element, cells, refs, total: wantedRefs.length, more };
    parts.grid = grid;
    catalog.ensure(refs);
    return;
  }

  // Add the next chunk without touching the cells already on screen.
  if (wanted > grid.cells.length) {
    const appended: IconRef[] = [];
    for (let index = grid.cells.length; index < wanted; index += 1) {
      const ref = wantedRefs[index];
      const cell = iconCell(ref, hooks, catalog);
      grid.refs.push(ref);
      grid.cells.push(cell);
      appended.push(ref);
      grid.grid.appendChild(cell);
    }
    if (appended.length > 0) catalog.ensure(appended);
  } else if (wanted < grid.cells.length) {
    for (const cell of grid.cells.slice(wanted)) cell.remove();
    grid.cells = grid.cells.slice(0, wanted);
    grid.refs = grid.refs.slice(0, wanted);
  }

  // Catalog chunks arrive asynchronously: repaint the cells already placed.
  for (let index = 0; index < grid.cells.length; index += 1) updateIconCell(grid.cells[index], grid.refs[index], catalog);
  catalog.ensure(grid.refs);

  const hidden = wantedRefs.length - grid.cells.length;
  if (hidden > 0) {
    if (!grid.more) {
      grid.more = moreButton(editor, hidden);
      content.appendChild(grid.more);
    } else {
      fillMoreButton(grid.more, hidden);
    }
  } else if (grid.more) {
    grid.more.remove();
    grid.more = null;
  }
}

function parseIconId(id: string): IconRef | null {
  const [set, ...rest] = id.split(":");
  return set && rest.length > 0 ? { set, name: rest.join(":") } : null;
}

function updateSvgFor(svg: SVGElement, ref: IconRef, catalog: IconCatalog): void {
  const glyph = catalog.glyph(ref);
  svg.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
  svg.innerHTML = glyph ? glyph.body : "";
}

interface SetCard {
  card: HTMLButtonElement;
  samples: HTMLElement;
  refs: IconRef[];
}

interface SetGridState {
  key: string;
  grid: HTMLElement;
  cards: SetCard[];
}

function renderCollections(editor: Editor, content: HTMLElement, summary: HTMLElement, catalog: IconCatalog, parts: BrowserParts): void {
  const failure = catalog.failure("iconify");
  if (!failure) void catalog.loadCollections();
  const retryNote = (message: string): HTMLElement =>
    errorNote("Iconify", message, () => {
      catalog.clearFailure("iconify");
      void catalog.loadCollections();
    });
  const collections = catalog.collections();
  if (collections.length === 0) {
    parts.sets = null;
    summary.textContent = "Iconify";
    content.replaceChildren(failure ? retryNote(failure) : skeleton("icon-sets", "Loading the Iconify collections…"));
    return;
  }
  summary.textContent = `${collections.length} Iconify collections`;
  const key = JSON.stringify([collections.map(({ prefix, name, total, samples }) => [prefix, name, total, samples]), failure !== null]);
  if (parts.sets?.key !== key || parts.sets.grid.parentElement !== content) {
    const isMui = (collection: IconifyCollection): number => (collection.prefix === MUI_SET ? 0 : 1);
    const cards = [...collections].sort((a, b) => isMui(a) - isMui(b)).map((collection) => collectionCard(editor, collection, catalog));
    const grid = el("div", "icon-set-grid");
    grid.append(...cards.map(({ card }) => card));
    content.replaceChildren(...(failure ? [retryNote(failure)] : []), grid);
    parts.sets = { key, grid, cards };
  } else {
    for (const { samples, refs } of parts.sets.cards) {
      samples.querySelectorAll<SVGElement>("svg").forEach((svg, index) => updateSvgFor(svg, refs[index], catalog));
    }
  }
  catalog.ensure(parts.sets.cards.flatMap(({ refs }) => refs));
}

function collectionCard(editor: Editor, collection: IconifyCollection, catalog: IconCatalog): SetCard {
  const card = el("button", "icon-set-card");
  card.type = "button";
  card.title = `${collection.name} - ${collection.total} icons`;

  const head = el("span", "icon-set-name");
  head.textContent = collection.prefix === MUI_SET ? MUI_TITLE : collection.name;
  const meta = el("span", "icon-set-meta");
  meta.textContent = `${collection.total} icons · ${collection.prefix}`;

  const samples = el("span", "icon-set-samples");
  const refs: IconRef[] = (collection.samples ?? []).slice(0, 5).map((name) => ({ set: collection.prefix, name }));
  for (const ref of refs) samples.appendChild(svgFor(ref, catalog));

  card.append(head, meta, samples);
  card.addEventListener("click", () => {
    state.collection = collection.prefix;
    state.query = "";
    state.limit = PAGE;
    saveIconBrowserState();
    editor.emit();
  });
  return { card, samples, refs };
}

/** The set's icons that match the search; MUI icons by their MUI name, in the chosen style. */
function matchingRefs(names: string[], catalog: IconCatalog): { refs: IconRef[]; total: number } {
  const query = state.query
    .trim()
    .toLowerCase()
    .replaceAll(/[\s_]+/g, "-");
  if (state.collection === MUI_SET) {
    const all = catalog.muiNames() ?? [];
    const wanted = query.replaceAll("-", "");
    return { refs: all.filter((name) => name.toLowerCase().includes(wanted)).map((name) => muiIcon(name, state.variant)), total: all.length };
  }
  return { refs: names.filter((name) => name.includes(query)).map((name) => ({ set: state.collection, name })), total: names.length };
}

function renderCollectionIcons(
  editor: Editor,
  content: HTMLElement,
  summary: HTMLElement,
  hooks: IconBrowserHooks,
  catalog: IconCatalog,
  parts: BrowserParts,
): void {
  const title = state.collection === MUI_SET ? "MUI icons" : state.collection;
  const showInstead = (element: HTMLElement): void => {
    summary.textContent = title;
    content.replaceChildren(element);
    parts.grid = null;
  };
  const failure = catalog.failure(state.collection);
  if (failure) {
    showInstead(
      errorNote(state.collection, failure, () => {
        catalog.clearFailure(state.collection);
        void catalog.loadCollection(state.collection);
      }),
    );
    return;
  }
  const names = catalog.collectionNames(state.collection);
  if (!names) {
    showInstead(skeleton("icons", `Loading ${title}…`));
    return;
  }
  const { refs, total } = matchingRefs(names, catalog);
  summary.textContent = `${refs.length} of ${total} ${state.collection === MUI_SET ? "MUI icons" : `icons in ${state.collection}`}`;
  syncIconGrid(editor, content, parts, `${state.collection}|${state.variant}|${state.query}`, refs, hooks, catalog);
  content.querySelector(".icons-search-all")?.remove();
  if (refs.length <= FEW_RESULTS && state.query.trim()) content.appendChild(searchEverywhereButton(editor));
}

function searchEverywhereButton(editor: Editor): HTMLButtonElement {
  const button = el("button", "btn btn-outline btn-sm icons-search-all");
  button.type = "button";
  button.textContent = "Search all Iconify sets";
  button.addEventListener("click", () => {
    state.collection = "";
    state.limit = PAGE;
    editor.emit();
  });
  return button;
}

function renderSearch(editor: Editor, content: HTMLElement, summary: HTMLElement, hooks: IconBrowserHooks, catalog: IconCatalog, parts: BrowserParts): void {
  const results = catalog.search(state.query, PAGE);
  if (!results) {
    const failure = catalog.searchFailure(state.query, PAGE);
    summary.textContent = failure ? "Iconify search" : "Searching Iconify…";
    parts.grid = null;
    content.replaceChildren(
      failure
        ? errorNote("Iconify search", failure, () => {
            catalog.clearSearchFailure(state.query, PAGE);
            void catalog.loadSearch(state.query, PAGE);
          })
        : skeleton("icons", `Searching all Iconify sets for "${state.query}"…`),
    );
    return;
  }
  const refs = results.map(parseIconId).filter((ref): ref is IconRef => ref !== null);
  summary.textContent = `${results.length} Iconify results for "${state.query}"`;
  syncIconGrid(editor, content, parts, `search|${state.query}`, refs, hooks, catalog);
}

// ------------------------------------------------------------ entry point

interface BrowserParts {
  toolbar: HTMLElement;
  content: HTMLElement;
  toolbarKey: string;
  contentKey: string;
  grid: GridState | null;
  sets: SetGridState | null;
  ownerEditor: Editor;
  ownerCatalog: IconCatalog;
  hooks: IconBrowserHooks;
}

const PARTS = new WeakMap<HTMLElement, BrowserParts>();
const BROWSER_HOOKS = new WeakMap<HTMLElement, IconBrowserHooks>();

/** The Icons tab: set picker, search and the icon grid. */
export function renderIconBrowser(editor: Editor, container: HTMLElement, summary: HTMLElement, hooks: IconBrowserHooks, catalog: IconCatalog = icons): void {
  let parts = PARTS.get(container);
  if (!parts || parts.ownerEditor !== editor || parts.ownerCatalog !== catalog) {
    container.replaceChildren();
    const toolbar = el("div", "icons-toolbar");
    const content = el("div", "icons-content");
    container.append(toolbar, content);
    parts = {
      toolbar,
      content,
      toolbarKey: "",
      contentKey: "",
      grid: null,
      sets: null,
      ownerEditor: editor,
      ownerCatalog: catalog,
      hooks: { onPick: (ref) => BROWSER_HOOKS.get(container)?.onPick(ref) },
    };
    PARTS.set(container, parts);
  }
  BROWSER_HOOKS.set(container, hooks);
  const current = parts;

  const toolbarKey = `${state.variant}|${state.collection}|${catalog.collections().length}`;
  if (current.toolbarKey !== toolbarKey) {
    current.toolbarKey = toolbarKey;
    const wasTyping = document.activeElement?.classList.contains("icons-search") && current.toolbar.contains(document.activeElement);
    renderToolbar(editor, current.toolbar, catalog);
    if (wasTyping) current.toolbar.querySelector<HTMLInputElement>(".icons-search")?.focus();
  } else {
    // The toolbar is reused: follow queries set from elsewhere (the inspector),
    // but never overwrite what the user is typing.
    const search = current.toolbar.querySelector(".icons-search") as HTMLInputElement | null;
    if (search && document.activeElement !== search && search.value !== state.query) search.value = state.query;
  }

  const contentKey = `${toolbarKey}|${state.query}|${state.limit}|${catalog.revision}`;
  if (current.contentKey === contentKey) return;
  current.contentKey = contentKey;

  if (state.collection) renderCollectionIcons(editor, current.content, summary, current.hooks, catalog, current);
  else if (state.query.trim()) renderSearch(editor, current.content, summary, current.hooks, catalog, current);
  else renderCollections(editor, current.content, summary, catalog, current);
}

/** Only for tests: resets the Browser's state. */
export function resetIconBrowserState(over: Partial<BrowserState> = {}): void {
  state.query = over.query ?? "";
  state.variant = over.variant ?? "filled";
  state.collection = over.collection ?? MUI_SET;
  state.limit = over.limit ?? PAGE;
}
