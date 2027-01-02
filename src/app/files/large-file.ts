// A gentle, dismissible notice for very large designs, suggesting hiding the
// panels or filtering the layers while editing.

import { designSize, isLargeDesign, LARGE_DESIGN_LAYERS } from "../../core/design/large-file.ts";
import type { Editor } from "../../core/editing/state.ts";
import { safeLocalStorage, type StorageLike } from "../../platform/design-storage.ts";
import { readStored, writeStored } from "../../platform/stored-value.ts";
import { button, el } from "../../ui/dom.ts";
import { getLocale, m } from "../base/i18n.ts";
import { glyphButton } from "../../ui/glyphs.ts";

const DISMISSED_KEY = "slate.large-file.dismissed";
const MAX_DISMISSED = 20;
const NOTICE =
  "island large-file-notice hidden border rounded-xl absolute bottom-[calc(24px_+_var(--bar))] left-1/2 -translate-x-1/2 z-8 flex items-center gap-2.25 max-w-[min(680px,calc(100%_-_32px))] py-2 pr-2.5 pl-2.75 border-[color:color-mix(in_srgb,var(--warning)_36%,var(--border))] bg-[color:color-mix(in_srgb,var(--warning)_8%,var(--surface))] shadow-island [#stage:not([data-view=canvas])_&]:hidden";

export interface LargeFileHooks {
  hidePanels(): void;
  focusLayers(): void;
}

export interface LargeFileOptions {
  storage?: StorageLike | null;
  threshold?: number;
}

export interface LargeFileNotice {
  render(): void;
}

/** The names of the designs it was dismissed for. */
function readDismissed(storage: StorageLike | null): Set<string> {
  const names = readStored(DISMISSED_KEY, storage);
  return new Set(Array.isArray(names) ? names.filter((name): name is string => typeof name === "string") : []);
}

export function createLargeFileNotice(
  editor: Editor,
  host: HTMLElement,
  hooks: LargeFileHooks,
  { storage = safeLocalStorage(), threshold = LARGE_DESIGN_LAYERS }: LargeFileOptions = {},
): LargeFileNotice {
  const dismissed = readDismissed(storage);
  const notice = el("div", NOTICE);
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  host.appendChild(notice);
  const hide = (): void => notice.classList.add("hidden");
  const offer = (label: string, run: () => void): HTMLElement =>
    button("btn btn-outline btn-xs", label, () => {
      run();
      hide();
    });
  const dismiss = (): void => {
    dismissed.add(editor.doc.name);
    writeStored(DISMISSED_KEY, [...dismissed].slice(-MAX_DISMISSED), storage);
    hide();
  };

  const noticeParts = (layers: number): HTMLElement[] => {
    const mark = el("span", "flex-none text-warning text-sm", "◆");
    mark.setAttribute("aria-hidden", "true");
    const copy = el("div", "flex flex-col gap-px min-w-0");
    copy.append(
      el("strong", "text-sm leading-[1.3]", m.large_design({ layers: layers.toLocaleString(getLocale() === "de" ? "de-DE" : "en-US") })),
      el("span", "text-muted text-xs leading-[1.35]", m.large_design_note()),
    );
    const actions = el("div", "flex flex-none gap-1");
    const dismissTitle = m.large_design_dismiss_title({ name: editor.doc.name || m.untitled() });
    actions.append(
      offer(m.large_design_hide_panels(), hooks.hidePanels),
      offer(m.large_design_filter(), hooks.focusLayers),
      glyphButton("btn btn-outline btn-xs", "close", m.large_design_dismiss(), dismissTitle, dismiss),
    );
    return [mark, copy, actions];
  };

  let shownRevision = -1;
  let shownKey = "";

  const render = (): void => {
    // Do not recount a large tree on every drag frame; catch up after the drop.
    if (editor.isPending() && shownRevision !== -1) return;
    if (shownRevision === editor.docRevision) return;
    shownRevision = editor.docRevision;
    if (!isLargeDesign(editor.doc, threshold) || dismissed.has(editor.doc.name)) {
      hide();
      shownKey = "";
      return;
    }
    const size = designSize(editor.doc);
    const key = `${editor.doc.name}:${size.layers}:${dismissed.size}`;
    notice.classList.remove("hidden");
    if (key === shownKey) return;
    shownKey = key;
    notice.replaceChildren(...noticeParts(size.layers));
  };

  return { render };
}
