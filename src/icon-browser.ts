// The Icons tab: browse the MUI and Iconify catalogs, search them and hand
// the picked icon to the editor. The catalogs load asynchronously; every load
// bumps the catalog revision, which is part of this view's cache key, so the
// grid fills in as data arrives.

import type { IconLibrary, IconRef } from "./model.ts";
import type { Editor } from "./state.ts";
import { iconLabel, icons, isMuiVariant, MUI_VARIANTS, MUI_VARIANT_LABELS, type IconCatalog, type MuiVariant } from "./icons.ts";
import { skeleton } from "./skeleton.ts";
import { safeLocalStorage } from "./design-storage.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
const PAGE = 120;
const STORAGE_KEY = "slate.icons";

interface BrowserState {
  library: IconLibrary;
  query: string;
  variant: MuiVariant;
  collection: string;
  limit: number;
}

export interface IconBrowserHooks {
  /** Puts the icon in the design: retargets a selected icon layer or adds one. */
  onPick: (ref: IconRef) => void;
}

const state: BrowserState = { library: "mui", query: "", variant: "filled", collection: "", limit: PAGE };

function storage() {
  return safeLocalStorage();
}

/** Restores the last library, variant and collection (the query stays empty). */
export function loadIconBrowserState(): void {
  try {
    const saved = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? "null") as Partial<BrowserState> | null;
    if (!saved) return;
    if (saved.library === "mui" || saved.library === "iconify") state.library = saved.library;
    if (isMuiVariant(saved.variant)) state.variant = saved.variant;
    if (typeof saved.collection === "string") state.collection = saved.collection;
  } catch {
    // A broken setting just means the defaults.
  }
}

function saveIconBrowserState(): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify({ library: state.library, variant: state.variant, collection: state.collection }));
  } catch {
    // Storage may be full or unavailable; the choice still applies this session.
  }
}

/** Points the browser at a reference, e.g. from the inspector. */
export function showIconInBrowser(ref: IconRef): void {
  state.library = ref.library;
  state.query = ref.name;
  if (ref.library === "mui" && isMuiVariant(ref.variant)) state.variant = ref.variant;
  if (ref.library === "iconify") state.collection = ref.set;
  state.limit = PAGE;
}

function el(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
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
  const button = el("button", "icon-cell") as HTMLButtonElement;
  button.type = "button";
  button.title = iconLabel(ref);
  button.setAttribute("aria-label", iconLabel(ref));
  if (!catalog.glyph(ref)) button.classList.add("pending");
  button.appendChild(svgFor(ref, catalog));
  button.addEventListener("click", () => hooks.onPick(ref));
  return button;
}

function errorNote(source: string, message: string, retry: () => void): HTMLElement {
  const box = el("div", "icons-error");
  const text = el("span");
  text.textContent = `${source}: ${message}`;
  const button = el("button", "ghost-btn") as HTMLButtonElement;
  button.type = "button";
  button.textContent = "Retry";
  button.addEventListener("click", retry);
  box.append(text, button);
  return box;
}

function moreButton(editor: Editor, hidden: number): HTMLButtonElement {
  const button = el("button", "ghost-btn") as HTMLButtonElement;
  button.type = "button";
  button.textContent = `Show ${Math.min(PAGE, hidden)} more`;
  button.addEventListener("click", () => {
    state.limit += PAGE;
    editor.emit();
  });
  return button;
}

// ------------------------------------------------------------ toolbar

function renderToolbar(editor: Editor, toolbar: HTMLElement, catalog: IconCatalog): void {
  toolbar.replaceChildren();

  const library = el("div", "seg");
  for (const [value, label] of [
    ["mui", "MUI icons"],
    ["iconify", "Iconify"],
  ] as const) {
    const button = el("button", state.library === value ? "active" : "") as HTMLButtonElement;
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      if (state.library === value) return;
      state.library = value;
      state.query = "";
      state.limit = PAGE;
      saveIconBrowserState();
      editor.emit();
    });
    library.appendChild(button);
  }
  toolbar.appendChild(library);

  const search = document.createElement("input");
  search.type = "search";
  search.className = "icons-search";
  search.placeholder = state.library === "mui" ? "Search MUI icons" : "Search all Iconify icons";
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

  if (state.library === "mui") {
    const variants = el("div", "seg");
    for (const variant of MUI_VARIANTS) {
      const button = el("button", state.variant === variant ? "active" : "") as HTMLButtonElement;
      button.type = "button";
      button.textContent = MUI_VARIANT_LABELS[variant];
      button.title = `MUI ${MUI_VARIANT_LABELS[variant]}`;
      button.addEventListener("click", () => {
        state.variant = variant;
        saveIconBrowserState();
        editor.emit();
      });
      variants.appendChild(button);
    }
    toolbar.appendChild(variants);
  } else {
    void catalog.loadCollections();
    const select = document.createElement("select");
    select.className = "icons-set-select";
    select.setAttribute("aria-label", "Icon collection");
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "All collections";
    select.appendChild(all);
    for (const collection of catalog.collections()) {
      const option = document.createElement("option");
      option.value = collection.prefix;
      option.textContent = `${collection.name} (${collection.prefix})`;
      if (collection.prefix === state.collection) option.selected = true;
      select.appendChild(option);
    }
    select.addEventListener("change", () => {
      state.collection = select.value;
      state.query = "";
      state.limit = PAGE;
      saveIconBrowserState();
      editor.emit();
    });
    toolbar.appendChild(select);
  }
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
  names: string[],
  refFor: (name: string) => IconRef,
  hooks: IconBrowserHooks,
  catalog: IconCatalog,
): void {
  const wanted = Math.min(state.limit, names.length);
  let grid = parts.grid?.key === key && parts.grid.grid.parentElement === content ? parts.grid : null;
  if (!grid || grid.total !== names.length) {
    content.replaceChildren();
    const element = el("div", "icon-grid");
    const refs: IconRef[] = [];
    const cells: HTMLButtonElement[] = [];
    for (let index = 0; index < wanted; index += 1) {
      const ref = refFor(names[index]);
      const cell = iconCell(ref, hooks, catalog);
      refs.push(ref);
      cells.push(cell);
      element.appendChild(cell);
    }
    content.appendChild(element);
    let more: HTMLButtonElement | null = null;
    if (names.length > wanted) {
      more = moreButton(editor, names.length - wanted);
      content.appendChild(more);
    }
    grid = { key, grid: element, cells, refs, total: names.length, more };
    parts.grid = grid;
    catalog.ensure(refs);
    return;
  }

  // Add the next chunk without touching the cells already on screen.
  if (wanted > grid.cells.length) {
    const appended: IconRef[] = [];
    for (let index = grid.cells.length; index < wanted; index += 1) {
      const ref = refFor(names[index]);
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

  const hidden = names.length - grid.cells.length;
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

function renderMuiGrid(editor: Editor, content: HTMLElement, summary: HTMLElement, hooks: IconBrowserHooks, catalog: IconCatalog, parts: BrowserParts): void {
  const failure = catalog.failure("mui");
  if (!catalog.muiReady() && !failure) void catalog.loadMui();
  if (!catalog.muiReady()) {
    content.replaceChildren();
    parts.grid = null;
    summary.textContent = "MUI";
    if (failure)
      content.appendChild(
        errorNote("MUI icons", failure, () => {
          catalog.clearFailure("mui");
          void catalog.loadMui();
        }),
      );
    if (!failure) content.appendChild(skeleton("icons", "Loading the MUI icon set…"));
    return;
  }

  const query = state.query.trim().toLowerCase();
  const all = catalog.muiNames();
  const names = query ? all.filter((name) => name.toLowerCase().includes(query)) : all;
  summary.textContent = `${names.length} of ${all.length} MUI icons`;
  syncIconGrid(editor, content, parts, `mui|${state.variant}|${query}`, names, (name) => ({ library: "mui", name, variant: state.variant }), hooks, catalog);
}

function parseIconId(id: string): IconRef | null {
  const [set, ...rest] = id.split(":");
  return set && rest.length > 0 ? { library: "iconify", set, name: rest.join(":") } : null;
}

function updateSvgFor(svg: SVGElement, ref: IconRef, catalog: IconCatalog): void {
  const glyph = catalog.glyph(ref);
  svg.setAttribute("viewBox", glyph ? `0 0 ${glyph.width} ${glyph.height}` : "0 0 24 24");
  svg.innerHTML = glyph ? glyph.body : "";
}

interface SetCardState {
  card: HTMLButtonElement;
  samples: HTMLElement;
  refs: IconRef[];
}

interface SetGridState {
  key: string;
  grid: HTMLElement;
  cards: SetCardState[];
}

function renderCollections(
  editor: Editor,
  content: HTMLElement,
  summary: HTMLElement,
  hooks: IconBrowserHooks,
  catalog: IconCatalog,
  parts: BrowserParts,
): void {
  const failure = catalog.failure("iconify");
  if (!failure) void catalog.loadCollections();
  const collections = catalog.collections();
  if (collections.length === 0) {
    content.replaceChildren();
    parts.sets = null;
    summary.textContent = "Iconify";
    if (failure)
      content.appendChild(
        errorNote("Iconify", failure, () => {
          catalog.clearFailure("iconify");
          void catalog.loadCollections();
        }),
      );
    else content.appendChild(skeleton("icon-sets", "Loading the Iconify collections…"));
    return;
  }
  summary.textContent = `${collections.length} Iconify collections`;
  const key = `${collections.map((collection) => `${collection.prefix}:${collection.name}:${collection.total}:${(collection.samples ?? []).join(",")}`).join("|")}|${failure ? "error" : ""}`;
  if (parts.sets?.key === key && parts.sets.grid.parentElement === content) {
    const refs: IconRef[] = [];
    for (const state of parts.sets.cards) {
      refs.push(...state.refs);
      const svgs = state.samples.querySelectorAll<SVGElement>("svg");
      state.refs.forEach((ref, index) => {
        if (svgs[index]) updateSvgFor(svgs[index], ref, catalog);
      });
    }
    catalog.ensure(refs);
    return;
  }
  content.replaceChildren();
  parts.grid = null;
  if (failure) {
    content.appendChild(
      errorNote("Iconify", failure, () => {
        catalog.clearFailure("iconify");
        void catalog.loadCollections();
      }),
    );
  }
  const list = el("div", "icon-set-grid");
  const cards: SetCardState[] = [];
  const allRefs: IconRef[] = [];
  for (const collection of collections) {
    const card = el("button", "icon-set-card") as HTMLButtonElement;
    card.type = "button";
    card.title = `${collection.name} - ${collection.total} icons`;
    const head = el("span", "icon-set-name");
    head.textContent = collection.name;
    const meta = el("span", "icon-set-meta");
    meta.textContent = `${collection.total} icons · ${collection.prefix}`;
    const samples = el("span", "icon-set-samples");
    const refs: IconRef[] = (collection.samples ?? []).slice(0, 5).map((name) => ({ library: "iconify", set: collection.prefix, name }));
    for (const ref of refs) {
      const svg = svgFor(ref, catalog);
      samples.appendChild(svg);
      allRefs.push(ref);
    }
    card.append(head, meta, samples);
    card.addEventListener("click", () => {
      state.collection = collection.prefix;
      state.query = "";
      state.limit = PAGE;
      saveIconBrowserState();
      editor.emit();
    });
    list.appendChild(card);
    cards.push({ card, samples, refs });
  }
  content.appendChild(list);
  parts.sets = { key, grid: list, cards };
  catalog.ensure(allRefs);
}

function renderCollectionIcons(
  editor: Editor,
  content: HTMLElement,
  summary: HTMLElement,
  hooks: IconBrowserHooks,
  catalog: IconCatalog,
  parts: BrowserParts,
): void {
  const failure = catalog.failure(state.collection);
  const names = catalog.collectionNames(state.collection);
  if (!names) {
    summary.textContent = state.collection;
    content.replaceChildren();
    parts.grid = null;
    if (failure) {
      content.appendChild(
        errorNote(state.collection, failure, () => {
          catalog.clearFailure(state.collection);
          void catalog.loadCollection(state.collection);
        }),
      );
    } else {
      content.appendChild(skeleton("icons", `Loading ${state.collection}…`));
    }
    return;
  }
  const query = state.query.trim().toLowerCase();
  const filtered = query ? names.filter((name) => name.includes(query)) : names;
  summary.textContent = `${filtered.length} icons in ${state.collection}`;
  syncIconGrid(
    editor,
    content,
    parts,
    `iconify|${state.collection}|${query}|${filtered.length}`,
    filtered,
    (name) => ({ library: "iconify", set: state.collection, name }),
    hooks,
    catalog,
  );
  if (failure) {
    content.appendChild(
      errorNote(state.collection, failure, () => {
        catalog.clearFailure(state.collection);
        void catalog.loadCollection(state.collection);
      }),
    );
  }
}

function renderSearch(editor: Editor, content: HTMLElement, summary: HTMLElement, hooks: IconBrowserHooks, catalog: IconCatalog, parts: BrowserParts): void {
  const results = catalog.search(state.query, PAGE);
  const failure = catalog.searchFailure(state.query, PAGE);
  if (!results) {
    summary.textContent = "Searching Iconify…";
    content.replaceChildren();
    parts.grid = null;
    if (failure) {
      content.appendChild(
        errorNote("Iconify search", failure, () => {
          catalog.clearSearchFailure(state.query, PAGE);
          void catalog.loadSearch(state.query, PAGE);
        }),
      );
    } else {
      content.appendChild(skeleton("icons", `Searching all Iconify sets for "${state.query}"…`));
    }
    return;
  }
  summary.textContent = `${results.length} Iconify results for "${state.query}"`;
  const valid = results.filter((id) => parseIconId(id) !== null);
  syncIconGrid(editor, content, parts, `search|${state.query}|${valid.join(",")}`, valid, (id) => parseIconId(id)!, hooks, catalog);
  if (failure) {
    content.appendChild(
      errorNote("Iconify search", failure, () => {
        catalog.clearSearchFailure(state.query, PAGE);
        void catalog.loadSearch(state.query, PAGE);
      }),
    );
  }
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

/** The Icons tab: library toggle, search and the icon grid. */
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

  const toolbarKey = `${state.library}|${state.variant}|${state.collection}|${state.library === "iconify" ? catalog.collections().length : 0}`;
  if (current.toolbarKey !== toolbarKey) {
    current.toolbarKey = toolbarKey;
    renderToolbar(editor, current.toolbar, catalog);
  } else {
    // The toolbar is reused: follow queries set from elsewhere (the inspector),
    // but never overwrite what the user is typing.
    const search = current.toolbar.querySelector(".icons-search") as HTMLInputElement | null;
    if (search && document.activeElement !== search && search.value !== state.query) search.value = state.query;
  }

  const contentKey = `${toolbarKey}|${state.query}|${state.limit}|${catalog.revision}`;
  if (current.contentKey === contentKey) return;
  current.contentKey = contentKey;

  const usesChunkedGrid = state.library === "mui" || Boolean(state.collection) || Boolean(state.query.trim());
  if (!usesChunkedGrid) {
    current.content.replaceChildren();
    current.grid = null;
  }
  if (state.library === "mui") renderMuiGrid(editor, current.content, summary, current.hooks, catalog, current);
  else if (state.collection) renderCollectionIcons(editor, current.content, summary, current.hooks, catalog, current);
  else if (state.query.trim()) renderSearch(editor, current.content, summary, current.hooks, catalog, current);
  else renderCollections(editor, current.content, summary, current.hooks, catalog, current);
}

/** Only for tests: resets the Browser's state. */
export function resetIconBrowserState(over: Partial<BrowserState> = {}): void {
  state.library = over.library ?? "mui";
  state.query = over.query ?? "";
  state.variant = over.variant ?? "filled";
  state.collection = over.collection ?? "";
  state.limit = over.limit ?? PAGE;
}
