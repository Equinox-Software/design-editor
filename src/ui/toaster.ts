// Short messages in a pile at the edge of the window: the newest in front, the
// others spread out while somebody looks at them.

import { alertBox, type Level, type Toast } from "./alert.ts";
import { glyphButton } from "./glyphs.ts";
import { removeAfterExit } from "./leave.ts";
import { m } from "../paraglide/messages.js";

/** How long a toast stays, longer the more there is to do about it. */
const STAYS: Record<Level, number> = { success: 3500, info: 3500, warning: 6000, error: 10_000 };
const MOST_TOASTS = 3;
/** Between the toasts of an open pile. */
const GAP = 10;
/** A swipe this far, or this fast in pixels per millisecond, throws a toast away. */
const SWIPE_DISTANCE = 45;
const SWIPE_SPEED = 0.4;

export interface Toaster {
  show: Toast;
  /** Moves the focus to the newest message; false when there is none. */
  focus(): boolean;
}

/** Piles up messages in `host`, above open dialogs too. */
export function createToaster(host: HTMLElement): Toaster {
  /** Newest first. */
  let toasts: HTMLElement[] = [];
  const timers = new Map<HTMLElement, number>();
  let isOpen = false;
  let returnFocus: HTMLElement | null = null;
  let raisedOver: Element | null = null;

  /** Popovers and dialogs lie on top of each other in the order they were opened. */
  const raise = (): void => {
    if (typeof host.showPopover !== "function") return;
    const dialog = [...document.querySelectorAll("dialog[open]")].at(-1) ?? null;
    const isShown = host.matches(":popover-open");
    if (isShown && dialog === raisedOver) return;
    raisedOver = dialog;
    if (isShown) host.hidePopover();
    host.showPopover();
  };

  const arrange = (): void => {
    let offset = 0;
    // Cards are as high as the front one, unless there is no such height yet.
    host.style.setProperty("--front", "0px");
    for (const [index, toast] of toasts.entries()) {
      toast.style.setProperty("--index", String(index));
      toast.style.setProperty("--offset", `${offset}px`);
      toast.style.zIndex = String(MOST_TOASTS - index);
      toast.toggleAttribute("data-behind", index > 0);
      offset += toast.firstElementChild!.clientHeight + GAP;
    }
    host.style.setProperty("--front", `${toasts[0]?.firstElementChild!.clientHeight ?? 0}px`);
    host.style.setProperty("--pile", `${Math.max(0, offset - GAP)}px`);
  };

  const pause = (): void => {
    for (const timer of timers.values()) window.clearTimeout(timer);
  };
  const wait = (toast: HTMLElement): void => {
    window.clearTimeout(timers.get(toast));
    if (!isOpen)
      timers.set(
        toast,
        window.setTimeout(() => close(toast), STAYS[toast.dataset.level as Level]),
      );
  };

  const setOpen = (shouldOpen: boolean): void => {
    if (isOpen === shouldOpen) return;
    isOpen = shouldOpen;
    host.toggleAttribute("data-open", isOpen);
    if (isOpen) pause();
    else toasts.forEach(wait);
  };

  const close = (toast: HTMLElement): void => {
    if (!toasts.includes(toast)) return;
    const hadFocus = toast.contains(document.activeElement);
    window.clearTimeout(timers.get(toast));
    timers.delete(toast);
    toasts = toasts.filter((other) => other !== toast);
    toast.classList.add("leaving");
    if (hadFocus) (toasts[0]?.querySelector<HTMLElement>(".alert-close") ?? returnFocus)?.focus();
    removeAfterExit(toast);
    arrange();
    if (toasts.length === 0) setOpen(false);
  };

  const attachSwipe = (toast: HTMLElement): void => {
    let start: { x: number; time: number } | null = null;
    const moved = (event: PointerEvent): number => event.clientX - start!.x;
    toast.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
      start = { x: event.clientX, time: event.timeStamp };
      toast.setPointerCapture(event.pointerId);
      toast.classList.add("swiping");
    });
    toast.addEventListener("pointermove", (event) => {
      if (start) toast.style.setProperty("--swipe", `${moved(event)}px`);
    });
    const release = (event: PointerEvent): void => {
      if (!start) return;
      const distance = moved(event);
      const speed = Math.abs(distance) / Math.max(1, event.timeStamp - start.time);
      start = null;
      toast.classList.remove("swiping");
      if (event.type === "pointerup" && (Math.abs(distance) > SWIPE_DISTANCE || (Math.abs(distance) > GAP && speed > SWIPE_SPEED))) {
        toast.style.setProperty("--swipe", `${Math.sign(distance) * 120}%`);
        close(toast);
      } else toast.style.removeProperty("--swipe");
    };
    toast.addEventListener("pointerup", release);
    toast.addEventListener("pointercancel", release);
  };

  const isMouse = (event: PointerEvent): boolean => event.pointerType !== "touch";
  host.addEventListener("pointerenter", (event) => isMouse(event) && setOpen(true));
  host.addEventListener("pointerleave", (event) => isMouse(event) && !host.contains(document.activeElement) && setOpen(false));
  host.addEventListener("click", () => toasts.length > 0 && setOpen(true));
  host.addEventListener("focusin", () => setOpen(true));
  host.addEventListener("focusout", (event) => {
    if (!host.contains(event.relatedTarget as Node | null) && !host.matches(":hover")) setOpen(false);
  });
  document.addEventListener("pointerdown", (event) => !host.contains(event.target as Node) && setOpen(false), { capture: true });
  host.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    const focused = toasts.find((toast) => toast.contains(document.activeElement));
    if (focused) close(focused);
  });

  return {
    show(message, level = "info") {
      const same = toasts.find((toast) => toast.querySelector(".alert-text")?.textContent === message);
      if (same) {
        window.clearTimeout(timers.get(same));
        timers.delete(same);
        toasts = toasts.filter((other) => other !== same);
        same.remove();
      }
      const toast = document.createElement("div");
      toast.className =
        "toast-card [-webkit-tap-highlight-color:transparent] absolute top-auto bottom-0 inset-x-0 h-(--front) transform-[translate(var(--swipe,0),calc(var(--index)_*_-10px))_scale(calc(1_-_var(--index)_*_0.05))] origin-top rounded-xl shadow-island overflow-hidden pointer-events-auto touch-pan-y cursor-default [#toast[data-open]_&]:h-auto [#toast[data-open]_&]:transform-[translate(var(--swipe,0),calc(var(--offset)_*_-1))] [&>.alert]:min-h-full [&>.alert]:border-[color:color-mix(in_srgb,var(--level)_30%,var(--surface))] data-behind:[&>.alert>*]:opacity-0 [#toast[data-open]_&]:[&>.alert>*]:opacity-100 [transition:opacity_0.16s_ease-out,box-shadow_0.16s_ease-out] starting:opacity-0 [&.leaving]:opacity-0 [&.leaving]:pointer-events-none [&>.alert>*]:[transition:opacity_0.16s_ease-out] motion-safe:[transition:opacity_0.2s_ease-out,transform_0.28s_var(--ease-out)] motion-safe:[&.swiping]:[transition:none] motion-safe:starting:translate-y-full";
      toast.dataset.level = level;
      toast.append(
        alertBox(
          level,
          message,
          glyphButton("btn btn-ghost btn-square btn-sm alert-close", "close", m.close(), m.close(), () => close(toast)),
        ),
      );
      attachSwipe(toast);
      toasts.unshift(toast);
      host.prepend(toast);
      raise();
      for (const old of toasts.slice(MOST_TOASTS)) close(old);
      arrange();
      wait(toast);
    },
    focus() {
      const button = toasts[0]?.querySelector<HTMLElement>(".alert-close");
      if (!button) return false;
      if (!host.contains(document.activeElement)) returnFocus = document.activeElement as HTMLElement | null;
      button.focus();
      return true;
    },
  };
}
