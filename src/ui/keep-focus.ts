// Redraws a panel under the hands of who is using it.

const FOCUSABLE = "input, select, textarea, button, summary, [tabindex]";

/** What a control is called within its section; it stays the same when the panel is drawn anew. */
function nameOf(control: Element): string {
  const section = control.closest("[data-section]")?.getAttribute("data-section") ?? "";
  const label = control.getAttribute("aria-label") ?? control.closest("label")?.querySelector("span")?.textContent ?? control.textContent ?? "";
  return `${section} ${control.tagName} ${label.trim()}`;
}

/** Whether something is being entered that a redraw would throw away. */
export function isEntering(container: HTMLElement): boolean {
  const active = document.activeElement;
  if (!active || !container.contains(active)) return false;
  if (active.closest(".color-open")) return true;
  if (active instanceof HTMLInputElement) return active.type === "color" || (active.type !== "checkbox" && active.value !== active.defaultValue);
  return active instanceof HTMLTextAreaElement && active.value !== active.defaultValue;
}

/** Draws the panel anew, with the focus on the control it was on. */
export function keepingFocus(container: HTMLElement, draw: () => void): void {
  const active = document.activeElement;
  const focused = active && container.contains(active) ? active : null;
  const controls = (): HTMLElement[] => [...container.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const name = focused ? nameOf(focused) : "";
  const position = focused
    ? controls()
        .filter((control) => nameOf(control) === name)
        .indexOf(focused as HTMLElement)
    : -1;
  draw();
  if (!focused || container.contains(focused)) return;
  const next = controls().filter((control) => nameOf(control) === name)[position];
  next?.focus({ preventScroll: true });
  if (next instanceof HTMLInputElement && (next.type === "text" || next.type === "number")) next.select();
}
