// A gentle, dismissible notice for very large designs, suggesting hiding the
// panels or filtering the layers while editing.

import { designSize, isLargeDesign, LARGE_DESIGN_LAYERS } from "../../core/design/large-file.ts";
import type { Editor } from "../../core/editing/state.ts";
import { safeLocalStorage, type StorageLike } from "../../platform/design-storage.ts";
import { el } from "../../ui/dom.ts";
import { getLocale, m } from "../base/i18n.ts";
import { glyphButton } from "../../ui/glyphs.ts";

const DISMISSED_KEY = "slate.large-file.dismissed";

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

function readDismissed(storage: StorageLike | null): Set<string> {
  try {
    const parsed = JSON.parse(storage?.getItem(DISMISSED_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : []);
  } catch {
    return new Set();
  }
}

function writeDismissed(storage: StorageLike | null, names: Set<string>): void {
  try {
    storage?.setItem(DISMISSED_KEY, JSON.stringify([...names].slice(-20)));
  } catch {
    // Dismissing still hides the notice for this session.
  }
}

export function createLargeFileNotice(editor: Editor, host: HTMLElement, hooks: LargeFileHooks, options: LargeFileOptions = {}): LargeFileNotice {
  const storage = options.storage === undefined ? safeLocalStorage() : options.storage;
  const threshold = options.threshold ?? LARGE_DESIGN_LAYERS;
  const dismissed = readDismissed(storage);
  const notice = el(
    "div",
    "island large-file-notice hidden border rounded-xl absolute bottom-[calc(24px_+_var(--bar))] left-1/2 -translate-x-1/2 z-8 flex items-center gap-2.25 max-w-[min(680px,calc(100%_-_32px))] py-2 pr-2.5 pl-2.75 border-[color:color-mix(in_srgb,var(--warning)_36%,var(--border))] bg-[color:color-mix(in_srgb,var(--warning)_8%,var(--surface))] shadow-island [#stage:not([data-view=canvas])_&]:hidden",
  );
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  host.appendChild(notice);
  let shownRevision = -1;
  let shownKey = "";

  const render = (): void => {
    // Do not recount a large tree on every drag frame; catch up after the drop.
    if (editor.isPending() && shownRevision !== -1) return;
    if (shownRevision === editor.docRevision) return;
    shownRevision = editor.docRevision;
    if (!isLargeDesign(editor.doc, threshold) || dismissed.has(editor.doc.name)) {
      notice.classList.add("hidden");
      shownKey = "";
      return;
    }
    const size = designSize(editor.doc);
    const key = `${editor.doc.name}:${size.layers}:${dismissed.size}`;
    notice.classList.remove("hidden");
    if (key === shownKey) return;
    shownKey = key;
    notice.replaceChildren();
    const mark = el("span", "flex-none text-warning text-sm");
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "◆";
    const copy = el("div", "flex flex-col gap-px min-w-0");
    const title = el("strong", "text-sm leading-[1.3]");
    const locale = getLocale() === "de" ? "de-DE" : "en-US";
    title.textContent = m.large_design({ layers: size.layers.toLocaleString(locale) });
    const text = el("span", "text-muted text-xs leading-[1.35]");
    text.textContent = m.large_design_note();
    copy.append(title, text);
    const actions = el("div", "flex flex-none gap-1");
    const hide = el("button", "btn btn-outline btn-xs", m.large_design_hide_panels());
    hide.type = "button";
    hide.addEventListener("click", () => {
      hooks.hidePanels();
      notice.classList.add("hidden");
    });
    const filter = el("button", "btn btn-outline btn-xs", m.large_design_filter());
    filter.type = "button";
    filter.addEventListener("click", () => {
      hooks.focusLayers();
      notice.classList.add("hidden");
    });
    const dismiss = glyphButton(
      "btn btn-outline btn-xs",
      "close",
      m.large_design_dismiss(),
      m.large_design_dismiss_title({ name: editor.doc.name || m.untitled() }),
      () => {
        dismissed.add(editor.doc.name);
        writeDismissed(storage, dismissed);
        notice.classList.add("hidden");
      },
    );
    actions.append(hide, filter, dismiss);
    notice.append(mark, copy, actions);
  };

  return { render };
}
