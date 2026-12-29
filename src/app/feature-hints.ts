// Contextual, skippable hints the first time a feature view or preview opens.

import { safeLocalStorage, type StorageLike } from "../platform/design-storage.ts";
import { el } from "../ui/dom.ts";

export const HINTS_STORAGE_KEY = "slate.hints.v1";

export type FeatureHintId = "screens" | "icons" | "live" | "checks" | "preview";

export interface FeatureHintState {
  skipped: boolean;
  seen: string[];
}

export interface FeatureHintDefinition {
  id: FeatureHintId;
  label: string;
  title: string;
  copy: string;
  target(): HTMLElement | null;
}

const IDS: readonly FeatureHintId[] = ["screens", "icons", "live", "checks", "preview"];

export const FEATURE_HINTS: readonly FeatureHintDefinition[] = [
  {
    id: "screens",
    label: "Screens",
    title: "Map your screens and links",
    copy: "Every root frame is a screen. Click a card to jump to it, hover to see its links, and select a layer and press L to connect it to another screen.",
    target: () =>
      document.querySelector<HTMLElement>("#screens-panel .flow-chart-switch") ??
      document.querySelector<HTMLElement>("#screens-panel .screens-actions") ??
      document.querySelector<HTMLElement>("#screens-panel .code-head"),
  },
  {
    id: "icons",
    label: "Icons",
    title: "Find an icon in any set",
    copy: "Search MUI or all Iconify sets, switch between filled, outlined and rounded, then click an icon to place it on the canvas.",
    target: () => document.querySelector<HTMLElement>("#icons-body .icons-toolbar") ?? document.querySelector<HTMLElement>("#icons-panel .code-head"),
  },
  {
    id: "live",
    label: "Live",
    title: "Edit a running page in place",
    copy: "Open the address of a local web app, click any element to change its styles, or capture the page as editable layers with the Capture menu.",
    target: () => document.querySelector<HTMLElement>("#live-form") ?? document.querySelector<HTMLElement>("#live-panel .code-head"),
  },
  {
    id: "checks",
    label: "Checks",
    title: "Fix common issues in one click",
    copy: "Findings jump to their layer, and contrast, small text, cut-off text and tiny tap targets get a Fix button. The audit runs again on every change.",
    target: () =>
      document.querySelector<HTMLElement>("#checks-body .checks-overview") ??
      document.querySelector<HTMLElement>("#checks-body .check-group") ??
      document.querySelector<HTMLElement>("#checks-panel .checks-head"),
  },
  {
    id: "preview",
    label: "Preview",
    title: "Try the design like a user",
    copy: "Switch screen, state, viewport, language and dark mode here. Click links in the design to move through the app just as people will.",
    target: () => document.querySelector<HTMLElement>("#preview-controls") ?? document.querySelector<HTMLElement>("#preview-close"),
  },
];

export function loadHintState(storage: StorageLike | null = safeLocalStorage()): FeatureHintState {
  try {
    const parsed = JSON.parse(storage?.getItem(HINTS_STORAGE_KEY) ?? "null") as Partial<FeatureHintState> | null;
    if (!parsed || typeof parsed !== "object") return { skipped: false, seen: [] };
    return {
      skipped: parsed.skipped === true,
      seen: Array.isArray(parsed.seen) ? IDS.filter((id) => parsed.seen!.includes(id)) : [],
    };
  } catch {
    return { skipped: false, seen: [] };
  }
}

export function saveHintState(state: FeatureHintState, storage: StorageLike | null = safeLocalStorage()): void {
  try {
    storage?.setItem(HINTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be full or unavailable; hints still close for this session.
  }
}

export function markHintSeen(id: FeatureHintId, storage: StorageLike | null = safeLocalStorage()): void {
  const state = loadHintState(storage);
  if (state.seen.includes(id)) return;
  saveHintState({ ...state, seen: [...state.seen, id] }, storage);
}

export function skipAllHints(storage: StorageLike | null = safeLocalStorage()): void {
  const state = loadHintState(storage);
  saveHintState({ ...state, skipped: true }, storage);
}

export function resetHints(storage: StorageLike | null = safeLocalStorage()): void {
  saveHintState({ skipped: false, seen: [] }, storage);
}

export interface FeatureHintsOptions {
  storage?: StorageLike | null;
}

export interface FeatureHints {
  /** Shows the hint for a feature the first time it is opened. */
  visit(id: FeatureHintId): void;
  /** Closes the visible hint, optionally only when it belongs to `id`. */
  close(id?: FeatureHintId): void;
  /** Clears what was seen and skipped, so hints show again. */
  reset(): void;
}

interface OpenHint {
  id: FeatureHintId;
  layer: HTMLElement;
  stop(): void;
}

export function createFeatureHints(options: FeatureHintsOptions = {}): FeatureHints {
  const storage = options.storage === undefined ? safeLocalStorage() : options.storage;
  let open: OpenHint | null = null;

  const close = (id?: FeatureHintId): void => {
    if (!open || (id && open.id !== id)) return;
    open.stop();
    open.layer.remove();
    open = null;
  };

  const show = (definition: FeatureHintDefinition, target: HTMLElement): void => {
    close();
    markHintSeen(definition.id, storage);
    const layer = el("div", "feature-hint-layer");
    layer.dataset.hint = definition.id;
    const spotlight = el("div", "feature-hint-spotlight");
    spotlight.setAttribute("aria-hidden", "true");
    const card = el("div", "feature-hint-card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-labelledby", `feature-hint-title-${definition.id}`);
    const kicker = el("span", "feature-hint-kicker");
    kicker.textContent = `Quick tip · ${definition.label}`;
    const title = el("strong", "feature-hint-title");
    title.id = `feature-hint-title-${definition.id}`;
    title.textContent = definition.title;
    const copy = el("p", "feature-hint-copy");
    copy.textContent = definition.copy;
    const foot = el("footer", "feature-hint-foot");
    const skip = el("button", "ghost-btn small feature-hint-skip", "Skip all tips");
    skip.type = "button";
    const got = el("button", "primary-btn small feature-hint-got", "Got it");
    got.type = "button";
    foot.append(skip, got);
    card.append(kicker, title, copy, foot);
    layer.append(spotlight, card);
    document.body.appendChild(layer);

    const place = (): void => {
      const rect = target.getBoundingClientRect();
      const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
      const vh = window.innerHeight || document.documentElement.clientHeight || 768;
      const pad = 4;
      spotlight.style.left = `${rect.left - pad}px`;
      spotlight.style.top = `${rect.top - pad}px`;
      spotlight.style.width = `${Math.max(0, rect.width) + pad * 2}px`;
      spotlight.style.height = `${Math.max(0, rect.height) + pad * 2}px`;
      const cardWidth = Math.min(340, vw - 24);
      const cardHeight = 190;
      const left = Math.min(Math.max(12, rect.left + rect.width / 2 - cardWidth / 2), Math.max(12, vw - cardWidth - 12));
      let top = rect.bottom + 14;
      if (top + cardHeight > vh) top = Math.max(12, rect.top - cardHeight - 14);
      card.style.width = `${cardWidth}px`;
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
    };
    place();

    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close(definition.id);
    };
    const onViewport = (): void => place();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onViewport);
    window.addEventListener("scroll", onViewport, true);
    const stop = (): void => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onViewport);
      window.removeEventListener("scroll", onViewport, true);
    };
    skip.addEventListener("click", () => {
      skipAllHints(storage);
      close(definition.id);
    });
    got.addEventListener("click", () => close(definition.id));
    open = { id: definition.id, layer, stop };
    got.focus();
  };

  return {
    visit(id) {
      if (open?.id === id) return;
      close();
      const state = loadHintState(storage);
      if (state.skipped || state.seen.includes(id)) return;
      const definition = FEATURE_HINTS.find((entry) => entry.id === id);
      const target = definition?.target();
      if (!definition || !target) return;
      show(definition, target);
    },
    close,
    reset() {
      close();
      resetHints(storage);
    },
  };
}
