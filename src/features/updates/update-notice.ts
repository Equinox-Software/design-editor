// The card in the bottom right corner: tells that a newer version is there and
// shows how far the update is.

import { m } from "../../paraglide/messages.js";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph, glyphButton } from "../../ui/glyphs.ts";
import { removeAfterExit } from "../../ui/leave.ts";

export type UpdateStep = "download" | "keep" | "start";

export interface UpdateNoticeOptions {
  /** The day of the newer version. */
  date: string;
  showNews(): void;
  /** Does the update; `progress` takes the share of a step that is done, from 0 to 1. */
  update(progress: (step: UpdateStep, share: number) => void): Promise<void>;
  /** Puts a problem in words. */
  problem(cause: unknown): string;
  /** The person closed the card. */
  dismissed(): void;
}

export interface UpdateNotice {
  update(): Promise<void>;
  close(): void;
}

/** The part of the bar each step takes. */
const STEPS: Record<UpdateStep, { from: number; to: number; label: () => string }> = {
  download: { from: 0, to: 0.86, label: m.update_downloading },
  keep: { from: 0.86, to: 0.96, label: m.update_keeping },
  start: { from: 0.96, to: 1, label: m.update_starting },
};
/** Between the card and the messages above it. */
const GAP = 12;

export function showUpdateNotice(options: UpdateNoticeOptions): UpdateNotice {
  const card = el(
    "section",
    "update-notice panel-motion fixed right-3 bottom-17 z-30 w-[min(340px,calc(100vw_-_24px))] p-3.5 rounded-xl border border-base-300 bg-base-100 text-base-content shadow-island motion-safe:starting:translate-y-3 max-sm:right-auto max-sm:left-1/2 max-sm:-translate-x-1/2 max-sm:bottom-[calc(120px_+_env(safe-area-inset-bottom))]",
  );
  card.setAttribute("aria-label", m.update_title());

  const badge = el("span", "grid place-items-center flex-none size-9 rounded-lg bg-primary text-primary-content [&_svg]:size-4.5");
  badge.append(glyph("prettify"));
  const title = el("strong", "block text-base font-semibold leading-[1.35]", m.update_ready());
  const detail = el("span", "block text-sm text-muted tabular-nums", options.date);
  detail.setAttribute("role", "status");
  const words = el("div", "flex-1 min-w-0");
  words.append(title, detail);
  const later = glyphButton("btn btn-ghost btn-sm -mt-1 -mr-1", "close", m.update_later(), m.update_later(), () => {
    close();
    options.dismissed();
  });
  const top = el("div", "flex items-start gap-3");
  top.append(badge, words, later);

  const bar = el("div", "h-1.5 mt-3 rounded-lg bg-base-200 overflow-hidden hidden");
  const filled = el(
    "div",
    "h-full w-full origin-left rounded-lg bg-[linear-gradient(90deg,var(--accent),color-mix(in_oklab,var(--accent),var(--success)_70%))] motion-safe:transition-transform motion-safe:duration-200 ease-out",
  );
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-label", m.update_title());
  bar.append(filled);

  const trouble = el("p", "mt-3 mb-0 mx-0 empty:hidden");
  const start = button("btn btn-primary btn-sm flex-1", m.update_now(), () => void update());
  const news = button("btn btn-ghost btn-sm flex-1", m.whats_new(), options.showNews);
  const actions = el("div", "flex gap-2 mt-3");
  actions.append(news, start);
  card.append(top, bar, trouble, actions);

  const root = document.documentElement;
  /** Messages stand above the card. */
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => root.style.setProperty("--notice", `${card.offsetHeight + GAP}px`));
  document.body.append(card);
  observer?.observe(card);

  const show = (step: UpdateStep, share: number): void => {
    const { from, to, label } = STEPS[step];
    const done = from + (to - from) * share;
    const percent = Math.round(done * 100);
    filled.style.transform = `scaleX(${done})`;
    bar.setAttribute("aria-valuenow", String(percent));
    if (title.textContent !== label()) title.textContent = label();
    detail.textContent = `${percent} %`;
  };

  const setRunning = (isRunning: boolean): void => {
    for (const part of [actions, later]) part.classList.toggle("hidden", isRunning);
    bar.classList.toggle("hidden", !isRunning);
    detail.setAttribute("aria-live", isRunning ? "off" : "polite");
  };

  let running: Promise<void> | null = null;
  const update = (): Promise<void> =>
    (running ??= (async () => {
      say(trouble, "");
      setRunning(true);
      show("download", 0);
      try {
        await options.update(show);
      } catch (cause) {
        setRunning(false);
        title.textContent = m.update_failed();
        detail.textContent = options.date;
        start.textContent = m.update_again();
        say(trouble, options.problem(cause), "error");
        running = null;
      }
    })());

  const close = (): void => {
    observer?.disconnect();
    root.style.removeProperty("--notice");
    card.classList.add("hidden");
    removeAfterExit(card);
  };
  return { update, close };
}
