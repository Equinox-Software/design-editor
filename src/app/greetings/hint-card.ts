// A hint over the page: a frame around what it is about, and a card beside it.

import { button, el } from "../../ui/dom.ts";
import { m } from "../base/i18n.ts";
import type { FeatureHint } from "./hint-texts.ts";

const SPOTLIGHT = "feature-hint-spotlight fixed border-2 border-primary rounded-lg shadow-[0_0_0_9999px_rgba(20,20,18,0.28)] pointer-events-none";
const CARD =
  "fixed z-1 flex flex-col gap-1.25 pt-3 pb-2.75 px-3.25 border border-[color:color-mix(in_srgb,var(--accent)_30%,var(--border))] rounded-xl bg-base-100 text-base-content shadow-island pointer-events-auto";
const SPOTLIGHT_PADDING = 4;
const CARD_WIDTH = 340;
/** What the card needs at most, to tell whether it fits below. */
const CARD_HEIGHT = 190;
const CARD_GAP = 14;
const EDGE = 12;

/** Frames the target, and puts the card below it, or above where there is no room. */
function place(target: HTMLElement, spotlight: HTMLElement, card: HTMLElement): void {
  const { left, top, bottom, width, height } = target.getBoundingClientRect();
  const windowWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
  const windowHeight = window.innerHeight || document.documentElement.clientHeight || 768;
  Object.assign(spotlight.style, {
    left: `${left - SPOTLIGHT_PADDING}px`,
    top: `${top - SPOTLIGHT_PADDING}px`,
    width: `${Math.max(0, width) + SPOTLIGHT_PADDING * 2}px`,
    height: `${Math.max(0, height) + SPOTLIGHT_PADDING * 2}px`,
  });
  const cardWidth = Math.min(CARD_WIDTH, windowWidth - EDGE * 2);
  const below = bottom + CARD_GAP;
  const fitsBelow = below + CARD_HEIGHT <= windowHeight;
  Object.assign(card.style, {
    width: `${cardWidth}px`,
    left: `${Math.min(Math.max(EDGE, left + width / 2 - cardWidth / 2), Math.max(EDGE, windowWidth - cardWidth - EDGE))}px`,
    top: `${fitsBelow ? below : Math.max(EDGE, top - CARD_HEIGHT - CARD_GAP)}px`,
  });
}

/** Returns what removes it. `close` is called for Escape and the button, `skipAll` for the other button. */
export function showHintCard(id: string, hint: FeatureHint, target: HTMLElement, close: () => void, skipAll: () => void): () => void {
  const spotlight = el("div", SPOTLIGHT);
  spotlight.setAttribute("aria-hidden", "true");
  const title = el("strong", "feature-hint-title font-display text-lg font-bold leading-[1.25]", hint.title());
  title.id = `feature-hint-title-${id}`;
  const done = button("btn btn-primary btn-xs feature-hint-got", m.got_it(), close);
  const foot = el("footer", "flex items-center justify-between gap-2 mt-1");
  foot.append(button("btn btn-outline btn-xs feature-hint-skip px-0 text-muted", m.skip_all_tips(), skipAll), done);
  const card = el("div", CARD);
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", title.id);
  card.append(
    el("span", "text-primary text-xs font-bold tracking-[0.06em] uppercase", m.quick_tip({ label: hint.label() })),
    title,
    el("p", "m-0 text-muted text-sm leading-[1.5]", hint.copy()),
    foot,
  );
  const layer = el("div", "feature-hint-layer fixed inset-0 z-80 pointer-events-none");
  layer.dataset.hint = id;
  layer.append(spotlight, card);
  document.body.append(layer);

  const follow = (): void => place(target, spotlight, card);
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  };
  follow();
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", follow);
  window.addEventListener("scroll", follow, true);
  done.focus();
  return () => {
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", follow);
    window.removeEventListener("scroll", follow, true);
    layer.remove();
  };
}
