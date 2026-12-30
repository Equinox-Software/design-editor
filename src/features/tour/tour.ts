// A short tour that can be skipped. It opens on the first start, and again from
// the settings, the menu or the command search.

import { createDialog } from "../../ui/dialog.ts";
import { button, el } from "../../ui/dom.ts";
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
        { keys: [m.tour_key_delete()], text: m.tour_tip_delete() },
        { keys: [m.tour_key_command(), "Z"], text: m.tour_tip_undo() },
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

/** Opens the welcome tour. Closing it early skips it; either way it is remembered on this device. */
export function showTour(options: TourOptions = {}): TourHandle {
  if (active) {
    active.dialog.focus();
    return active;
  }
  const storage = storageFor(options);
  let index = 0;
  let isDone = false;

  const dialog = createDialog({
    title: "",
    size: "medium",
    className: "tour [&_.dialog-head]:flex-nowrap [&_.dialog-body]:flex [&_.dialog-body]:flex-col [&_.dialog-body]:gap-3 [&_.dialog-body]:min-h-42.5",
    onClose: () => {
      active = null;
      markTourSeen(storage);
      options.onDone?.(isDone ? "done" : "skipped");
    },
  });

  const visual = el(
    "span",
    "grid flex-none size-8 place-items-center rounded-lg bg-primary-soft text-primary [&_svg]:size-4.5 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.4] [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round]",
  );
  visual.setAttribute("aria-hidden", "true");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 16 16");
  visual.append(icon);
  dialog.head.prepend(visual);

  const copy = el("p", "");
  const tips = el("ul", "tour-tips flex flex-col gap-2 m-0 p-0 list-none [&[hidden]]:hidden [&_li]:flex [&_li]:flex-wrap [&_li]:items-center [&_li]:gap-1.5");
  dialog.body.setAttribute("aria-live", "polite");
  dialog.body.append(copy);
  const note = options.example === false ? null : el("p", "tour-example-note text-muted", m.tour_example_note());
  if (note) dialog.body.append(note);
  dialog.body.append(tips);

  const dots = el("span", "tour-dots flex gap-1.5 mr-auto");
  dots.setAttribute("role", "img");
  dots.append(
    ...TOUR_STEPS.map(() =>
      el(
        "span",
        "tour-dot size-1.5 rounded-xl bg-line-strong [&.active]:w-4.5 [&.active]:bg-primary motion-safe:[transition:width_0.18s_var(--ease-out),background-color_0.18s_ease]",
      ),
    ),
  );
  const back = button("btn btn-ghost btn-sm tour-back", m.tour_back(), () => show(index - 1));
  const next = button("btn btn-primary btn-sm tour-next", m.tour_next(), () => {
    if (index < TOUR_STEPS.length - 1) return show(index + 1);
    isDone = true;
    dialog.close();
  });
  dialog.foot.append(dots, back, next);

  const show = (wanted: number): void => {
    index = wanted;
    const step = TOUR_STEPS[index];
    dialog.title.textContent = step.title;
    copy.textContent = step.copy;
    icon.innerHTML = step.icon;
    const shownTips = step.tips.filter((tip) => !tip.keys || showsShortcuts());
    tips.replaceChildren(
      ...shownTips.map((tip) => {
        const entry = el("li");
        entry.append(...(tip.keys ?? []).map((key) => el("kbd", "kbd kbd-sm", key)), tip.text);
        return entry;
      }),
    );
    tips.hidden = shownTips.length === 0;
    dots.setAttribute("aria-label", m.tour_progress({ step: index + 1, total: TOUR_STEPS.length }));
    for (const [at, dot] of [...dots.children].entries()) dot.classList.toggle("active", at === index);
    note?.classList.toggle("hidden", index > 0);
    back.classList.toggle("hidden", index === 0);
    next.textContent = index === TOUR_STEPS.length - 1 ? m.tour_start() : m.tour_next();
    if (back.classList.contains("hidden") && dialog.element.open) next.focus();
  };

  show(0);
  dialog.open(next);
  active = { dialog: dialog.element, close: dialog.close };
  return active;
}

/** Opens the tour only when it has not been skipped or finished before. */
export function maybeShowTour(options: TourOptions = {}): TourHandle | null {
  const storage = storageFor(options);
  if (tourSeen(storage)) return null;
  return showTour({ ...options, storage });
}
