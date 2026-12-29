// A short tour that can be skipped. It opens on the first start, and again from
// the settings, the menu or the command search.

import { brandMarkSrc } from "../../ui/brand.ts";
import { removeAfterExit } from "../../ui/leave.ts";
import { showsShortcuts } from "../../ui/shortcut-label.ts";
import { safeLocalStorage, type StorageLike } from "../../platform/design-storage.ts";
import { m } from "../../paraglide/messages.js";

export const TOUR_STORAGE_KEY = "slate.tour.v1";

export interface TourTip {
  /** Keys shown as keyboard hints before the text. */
  keys?: string[];
  text: string;
}

export interface TourStep {
  title: string;
  copy: string;
  tips: TourTip[];
  /** Inline SVG body, 16 x 16. */
  icon: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    get title() {
      return m.tour_title_welcome();
    },
    get copy() {
      return m.tour_copy_welcome();
    },
    tips: [],
    icon: '<path d="M8 1.7l1.9 4.4 4.4 1.9-4.4 1.9L8 14.3l-1.9-4.4L1.7 8l4.4-1.9z"/>',
  },
  {
    get title() {
      return m.tour_title_canvas();
    },
    get copy() {
      return m.tour_copy_canvas();
    },
    get tips() {
      return [
        { keys: ["V"], text: m.tour_tip_select() },
        { keys: ["R"], text: m.tour_tip_rect() },
        { keys: ["Space"], text: m.tour_tip_pan() },
      ];
    },
    icon: '<rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M2 6h12M5.5 6v7.5"/>',
  },
  {
    get title() {
      return m.tour_title_layers();
    },
    get copy() {
      return m.tour_copy_layers();
    },
    get tips() {
      return [
        { keys: ["Arrows"], text: m.tour_tip_nudge() },
        { keys: ["Del"], text: m.tour_tip_delete() },
        { keys: ["Ctrl/⌘", "Z"], text: m.tour_tip_undo() },
      ];
    },
    icon: '<path d="M8 2.2l5.5 2.8L8 7.8 2.5 5z"/><path d="M2.5 8L8 10.8 13.5 8M2.5 11L8 13.8 13.5 11"/>',
  },
  {
    get title() {
      return m.tour_title_navigate();
    },
    get copy() {
      return m.tour_copy_navigate();
    },
    get tips() {
      return [{ keys: ["P"], text: m.tour_tip_preview() }, { keys: ["?"], text: m.tour_tip_shortcuts() }, { text: m.tour_tip_reopen() }];
    },
    icon: '<circle cx="8" cy="8" r="5.8"/><path d="M6 10l1.2-3.2L10.5 5.5 9.3 8.8z"/>',
  },
];

export interface TourOptions {
  /** Storage for remembering that the tour was seen. Null disables persistence. */
  storage?: Pick<StorageLike, "getItem" | "setItem"> | null;
  /** Notes that the tour runs with an example project. Defaults to true. */
  example?: boolean;
  /** Called after the dialog closes, with whether the user skipped or finished it. */
  onDone?: (reason: "skipped" | "done") => void;
}

export interface TourHandle {
  dialog: HTMLDialogElement;
  close(): void;
}

function storageFor(options: TourOptions): Pick<StorageLike, "getItem" | "setItem"> | null {
  return options.storage === undefined ? safeLocalStorage() : options.storage;
}

/** True once the tour was skipped or finished on this system/browser. */
export function tourSeen(storage: Pick<StorageLike, "getItem"> | null = safeLocalStorage()): boolean {
  try {
    return storage?.getItem(TOUR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markTourSeen(storage: Pick<StorageLike, "setItem"> | null = safeLocalStorage()): void {
  try {
    storage?.setItem(TOUR_STORAGE_KEY, "1");
  } catch {
    // Storage may be full or unavailable; the tour still works this session.
  }
}

/** True on the first start of the editor on this system. */
export function shouldShowTour(storage: Pick<StorageLike, "getItem"> | null = safeLocalStorage()): boolean {
  return !tourSeen(storage);
}

let active: TourHandle | null = null;

/**
 * Opens the welcome tour modal. Skipping, finishing, Escape and clicking the
 * backdrop all close it and remember it on this device.
 */
export function showTour(options: TourOptions = {}): TourHandle {
  if (active) {
    active.dialog.focus();
    return active;
  }
  const storage = storageFor(options);
  const dialog = document.createElement("dialog");
  dialog.className =
    "tour m-auto w-[min(480px,calc(100vw-32px))] max-h-[calc(100dvh-32px)] overflow-auto overscroll-contain rounded-2xl border border-slate-border bg-slate-surface p-0 text-slate-text shadow-xl";
  dialog.setAttribute("aria-labelledby", "tour-title");
  dialog.setAttribute("closedby", "any");

  const card = document.createElement("div");
  card.className = "tour-card card bg-slate-surface";

  const head = document.createElement("header");
  head.className = "tour-head flex items-center justify-between gap-3 px-6 pt-5";
  const brand = document.createElement("span");
  brand.className = "tour-brand inline-flex items-center gap-2 font-display text-sm font-bold tracking-[-0.01em]";
  const mark = document.createElement("img");
  mark.src = brandMarkSrc();
  mark.alt = "";
  mark.width = 20;
  mark.height = 20;
  const brandName = document.createElement("span");
  brandName.textContent = "Slate";
  const progress = document.createElement("span");
  progress.className = "tour-progress badge badge-ghost badge-sm font-mono text-[11px] tabular-nums";
  brand.append(mark, brandName);
  head.append(brand, progress);

  const body = document.createElement("div");
  body.className = "tour-body card-body flex min-h-[200px] flex-col gap-2 px-6 py-5";
  body.setAttribute("aria-live", "polite");
  const visual = document.createElement("span");
  visual.className = "tour-visual grid size-10 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary";
  visual.setAttribute("aria-hidden", "true");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGElement;
  icon.setAttribute("viewBox", "0 0 16 16");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("class", "size-5 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.4]");
  visual.appendChild(icon);
  const heading = document.createElement("h1");
  heading.id = "tour-title";
  heading.className = "m-0 mt-1 font-display text-[21px] font-bold leading-tight tracking-[-0.02em]";
  const copy = document.createElement("p");
  copy.className = "tour-copy m-0 max-w-[56ch] text-[13px] leading-relaxed text-slate-muted";
  const tips = document.createElement("ul");
  tips.className = "tour-tips mt-1.5 flex list-none flex-col gap-1.5 p-0";
  body.append(visual, heading, copy);
  if (options.example !== false) {
    const example = document.createElement("p");
    example.className =
      "tour-example-note m-0 flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 text-[12px] leading-snug text-slate-text";
    const label = document.createElement("strong");
    label.className = "shrink-0 font-semibold";
    label.textContent = m.tour_example_label();
    example.append(label, document.createTextNode(m.tour_example_note()));
    body.append(example);
  }
  body.append(tips);

  const foot = document.createElement("footer");
  foot.className = "tour-foot flex flex-col gap-3 px-6 pt-1 pb-5";
  const dots = document.createElement("span");
  dots.className = "tour-dots flex items-center gap-1.5";
  dots.setAttribute("aria-hidden", "true");
  const actions = document.createElement("div");
  actions.className = "tour-actions flex items-center gap-2";
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "tour-skip btn btn-ghost btn-sm px-0 text-slate-muted hover:text-slate-text";
  skip.textContent = m.tour_skip();
  const spacer = document.createElement("span");
  spacer.className = "tour-spacer flex-1";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "tour-back btn btn-ghost btn-sm min-w-[76px] disabled:opacity-40";
  back.textContent = m.tour_back();
  const next = document.createElement("button");
  next.type = "button";
  next.className = "tour-next btn btn-primary btn-sm min-w-[76px]";
  next.textContent = m.tour_next();
  next.autofocus = true;
  actions.append(skip, spacer, back, next);
  foot.append(dots, actions);

  card.append(head, body, foot);
  dialog.appendChild(card);

  let index = 0;
  let closed = false;
  let closingReason: "skipped" | "done" | null = null;

  const renderStep = (): void => {
    const step = TOUR_STEPS[index];
    progress.textContent = m.tour_progress({ step: index + 1, total: TOUR_STEPS.length });
    heading.textContent = step.title;
    copy.textContent = step.copy;
    icon.innerHTML = step.icon;
    const shownTips = step.tips.filter((tip) => !tip.keys || showsShortcuts());
    tips.replaceChildren(
      ...shownTips.map((tip) => {
        const li = document.createElement("li");
        li.className = "flex flex-wrap items-center gap-1.5 text-[12.5px] leading-snug";
        if (tip.keys) {
          for (const key of tip.keys) {
            const kbd = document.createElement("kbd");
            kbd.className = "kbd kbd-sm border-base-300 bg-base-200 font-mono";
            kbd.textContent = key;
            li.appendChild(kbd);
          }
        }
        li.appendChild(document.createTextNode(tip.text));
        return li;
      }),
    );
    tips.hidden = shownTips.length === 0;
    dots.replaceChildren(
      ...TOUR_STEPS.map((_entry, at) => {
        const dot = document.createElement("span");
        dot.className = at === index ? "tour-dot active h-1.5 w-[18px] rounded-full bg-primary" : "tour-dot h-1.5 w-1.5 rounded-full bg-base-300";
        return dot;
      }),
    );
    dots.dataset.step = String(index + 1);
    back.disabled = index === 0;
    next.textContent = index === TOUR_STEPS.length - 1 ? m.tour_start() : m.tour_next();
  };

  const advance = (delta: number): void => {
    const wanted = Math.max(0, Math.min(TOUR_STEPS.length - 1, index + delta));
    if (wanted === index) return;
    index = wanted;
    renderStep();
    if (document.activeElement === back && back.disabled) next.focus();
  };

  const finish = (reason: "skipped" | "done"): void => {
    if (closed) return;
    closed = true;
    markTourSeen(storage);
    active = null;
    removeAfterExit(dialog);
    options.onDone?.(reason);
  };

  const dismiss = (reason: "skipped" | "done"): void => {
    if (closed) return;
    closingReason = reason;
    markTourSeen(storage);
    if (typeof dialog.close === "function") {
      try {
        dialog.close(reason === "skipped" ? "skip" : "done");
      } catch {
        // The dialog may already be closed; cleanup below still runs.
      }
    }
    finish(reason);
  };

  next.addEventListener("click", () => {
    if (index >= TOUR_STEPS.length - 1) {
      dismiss("done");
      return;
    }
    advance(1);
  });
  back.addEventListener("click", () => advance(-1));
  skip.addEventListener("click", () => dismiss("skipped"));
  dialog.addEventListener("click", (event) => {
    // Clicking the backdrop (outside the card) skips the tour.
    if (event.target === dialog) dismiss("skipped");
  });
  dialog.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key !== "Escape") return;
    event.preventDefault();
    dismiss("skipped");
  });
  dialog.addEventListener("close", () => {
    const reason = closingReason ?? (dialog.returnValue === "done" ? "done" : "skipped");
    finish(reason);
    dialog.returnValue = "";
  });

  renderStep();
  document.body.appendChild(dialog);
  active = { dialog, close: () => skip.click() };
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  next.focus();
  return active;
}

/** Opens the tour only when it has not been skipped or finished before. */
export function maybeShowTour(options: TourOptions = {}): TourHandle | null {
  const storage = storageFor(options);
  if (tourSeen(storage)) return null;
  return showTour({ ...options, storage });
}
