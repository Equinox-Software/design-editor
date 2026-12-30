// What the Icons tab shows. The set and the style are remembered, the search is not.

import type { IconRef } from "../../core/design/model.ts";
import type { Editor } from "../../core/editing/state.ts";
import { isMuiVariant, MUI_SET, muiNameOf, type MuiVariant } from "../../core/icons/mui-icons.ts";
import { readStored, writeStored } from "../../platform/stored-value.ts";

/** How many icons are shown at first, and with every press on "more". */
export const PAGE = 120;
const STORAGE_KEY = "slate.icons";

interface Browsing {
  query: string;
  /** Style of the MUI icons on show. */
  variant: MuiVariant;
  /** Prefix of the set on show; empty for all of them. */
  collection: string;
  limit: number;
}

const START: Browsing = { query: "", variant: "filled", collection: MUI_SET, limit: PAGE };

export const browsing: Browsing = { ...START };

export function loadIconBrowserState(): void {
  const saved = readStored(STORAGE_KEY) as Partial<Browsing> | null;
  if (isMuiVariant(saved?.variant)) browsing.variant = saved.variant;
  if (typeof saved?.collection === "string") browsing.collection = saved.collection;
}

const save = (): void => writeStored(STORAGE_KEY, { variant: browsing.variant, collection: browsing.collection });

/** Points the browser at an icon, e.g. from the inspector. */
export function showIconInBrowser(ref: IconRef): void {
  const mui = muiNameOf(ref);
  Object.assign(browsing, { collection: ref.set, query: mui?.name ?? ref.name, variant: mui?.variant ?? browsing.variant, limit: PAGE });
}

/** The search goes on in the chosen set, unless another one is given. */
export function chooseSet(editor: Editor, collection: string, query = browsing.query): void {
  Object.assign(browsing, { collection, query, limit: PAGE });
  save();
  editor.emit();
}

export function chooseVariant(editor: Editor, variant: MuiVariant): void {
  browsing.variant = variant;
  save();
  editor.emit();
}

export function searchFor(query: string): void {
  Object.assign(browsing, { query, limit: PAGE });
}

/** Looks in all sets for this search only. */
export function searchEverywhere(editor: Editor): void {
  Object.assign(browsing, { collection: "", limit: PAGE });
  editor.emit();
}

export function showMore(editor: Editor): void {
  browsing.limit += PAGE;
  editor.emit();
}

/** Only for tests. */
export function resetIconBrowserState(over: Partial<Browsing> = {}): void {
  Object.assign(browsing, START, over);
}
