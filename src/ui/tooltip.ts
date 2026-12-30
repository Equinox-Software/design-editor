// Replaces the browser's slow, unstyleable native title tooltip with a small
// floating bubble. The title attribute is preserved while the bubble is hidden
// and restored after so accessibility and tests keep seeing the same markup.

export interface TooltipOptions {
  /** Hover delay before the bubble appears, in ms. */
  delay?: number;
}

export function installTooltips(doc: Document = document, win: Window = window, options: TooltipOptions = {}): () => void {
  const delay = options.delay ?? 320;
  const bubble = doc.createElement("div");
  bubble.className =
    "app-tooltip fixed z-120 max-w-[min(280px,calc(100vw_-_16px))] py-1.25 px-2 rounded-lg bg-brand-ink text-brand-paper shadow-[0_2px_6px_rgba(0,0,0,0.16),0_8px_24px_rgba(0,0,0,0.16)] font-sans text-xs font-medium leading-[1.35] wrap-anywhere pointer-events-none [&[hidden]]:hidden [transition:opacity_0.14s_ease-out,translate_0.18s_var(--ease-out)] starting:opacity-0 motion-safe:starting:[translate:0_3px]";
  bubble.id = "app-tooltip";
  bubble.setAttribute("role", "tooltip");
  bubble.hidden = true;
  doc.body.appendChild(bubble);

  let current: HTMLElement | null = null;
  let savedTitle: string | null = null;
  let savedDescribedBy: string | null = null;
  let timer = 0;

  const place = (target: HTMLElement): void => {
    const rect = target.getBoundingClientRect();
    const box = bubble.getBoundingClientRect();
    const gap = 9;
    let left = rect.left + rect.width / 2 - box.width / 2;
    left = Math.max(8, Math.min(left, win.innerWidth - box.width - 8));
    let top = rect.top - box.height - gap;
    if (top < 8) top = rect.bottom + gap;
    bubble.style.left = `${Math.round(left)}px`;
    bubble.style.top = `${Math.round(top)}px`;
  };

  const hide = (): void => {
    if (timer) win.clearTimeout(timer);
    timer = 0;
    if (current) {
      if (!current.hasAttribute("title") && savedTitle !== null) current.setAttribute("title", savedTitle);
      if (savedDescribedBy === null) current.removeAttribute("aria-describedby");
      else if (savedDescribedBy !== current.getAttribute("aria-describedby")) current.setAttribute("aria-describedby", savedDescribedBy);
    }
    current = null;
    savedTitle = null;
    savedDescribedBy = null;
    bubble.hidden = true;
    bubble.textContent = "";
  };

  const show = (target: HTMLElement): void => {
    const title = target.getAttribute("title");
    if (!title) return;
    if (current === target && !bubble.hidden) return;
    hide();
    current = target;
    savedTitle = title;
    savedDescribedBy = target.getAttribute("aria-describedby");
    target.removeAttribute("title");
    target.setAttribute("aria-describedby", [savedDescribedBy, bubble.id].filter(Boolean).join(" "));
    bubble.textContent = title;
    bubble.hidden = false;
    place(target);
  };

  const targetFrom = (event: Event): HTMLElement | null => {
    const node = event.target as { closest?: (selector: string) => HTMLElement | null } | null;
    if (!node || typeof node.closest !== "function") return null;
    const target = node.closest("[title]");
    return target && target !== bubble ? target : null;
  };

  const onOver = (event: Event): void => {
    if ((event as PointerEvent).pointerType === "touch") return;
    const target = targetFrom(event);
    if (!target || target === current) return;
    if (current) hide();
    if (timer) win.clearTimeout(timer);
    if (delay <= 0) show(target);
    else timer = win.setTimeout(() => show(target), delay);
  };

  const onOut = (event: Event): void => {
    if (!current) return;
    const related = (event as MouseEvent).relatedTarget as Node | null;
    if (related && typeof related.nodeType === "number" && current.contains(related)) return;
    hide();
  };

  const onFocusIn = (event: Event): void => {
    const target = targetFrom(event);
    if (!target) return;
    let keyboard: boolean;
    try {
      keyboard = target.matches(":focus-visible");
    } catch {
      keyboard = true;
    }
    if (!keyboard) return;
    if (timer) win.clearTimeout(timer);
    show(target);
  };

  const onKeyDown = (event: Event): void => {
    if ((event as KeyboardEvent).key === "Escape") hide();
  };
  const onPointerDown = (): void => hide();
  const onViewportChange = (): void => hide();

  doc.addEventListener("pointerover", onOver);
  doc.addEventListener("pointerout", onOut);
  doc.addEventListener("focusin", onFocusIn);
  doc.addEventListener("focusout", hide);
  doc.addEventListener("pointerdown", onPointerDown);
  doc.addEventListener("click", onPointerDown);
  doc.addEventListener("keydown", onKeyDown);
  win.addEventListener("scroll", onViewportChange, true);
  win.addEventListener("resize", onViewportChange);
  win.addEventListener("blur", onViewportChange);

  return () => {
    hide();
    doc.removeEventListener("pointerover", onOver);
    doc.removeEventListener("pointerout", onOut);
    doc.removeEventListener("focusin", onFocusIn);
    doc.removeEventListener("focusout", hide);
    doc.removeEventListener("pointerdown", onPointerDown);
    doc.removeEventListener("click", onPointerDown);
    doc.removeEventListener("keydown", onKeyDown);
    win.removeEventListener("scroll", onViewportChange, true);
    win.removeEventListener("resize", onViewportChange);
    win.removeEventListener("blur", onViewportChange);
    bubble.remove();
  };
}
