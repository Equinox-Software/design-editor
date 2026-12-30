// Number inputs that also change by dragging their label and by the arrow keys.

/** Announces that dragging a label begins or ends. A listener that cancels the first event shows every value on the way. */
export const SCRUB_START = "slate:scrub-start";
export const SCRUB_END = "slate:scrub-end";
/** Pixels before a press on the label counts as dragging. */
const SLACK = 3;
const FINE_PIXELS = 4;

const stepOf = (input: HTMLInputElement): number => Number(input.step) || 1;

function put(input: HTMLInputElement, value: number): void {
  const least = input.min === "" ? -Infinity : Number(input.min);
  const most = input.max === "" ? Infinity : Number(input.max);
  input.value = String(Math.round(Math.min(most, Math.max(least, value)) * 100) / 100);
}

/** `commit` applies what the input shows. */
export function makeAdjustable(label: HTMLElement, input: HTMLInputElement, commit: () => void): void {
  label.classList.add(
    "scrub",
    "self-stretch",
    "flex",
    "items-center",
    "-my-0.75",
    "mr-0",
    "-ml-2",
    "pl-2",
    "cursor-ew-resize",
    "touch-none",
    "select-none",
    "[.field:hover>&]:text-base-content",
  );
  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const direction = event.key === "ArrowUp" ? 1 : -1;
    put(input, Number(input.value) + direction * stepOf(input) * (event.shiftKey ? 10 : 1));
    input.defaultValue = input.value;
    commit();
  });

  label.addEventListener("pointerdown", (press) => {
    if (press.button !== 0 || input.disabled) return;
    const from = Number(input.value);
    const step = stepOf(input);
    let isDragging = false;
    let isLive = false;
    const move = (event: PointerEvent): void => {
      const distance = event.clientX - press.clientX;
      if (!isDragging) {
        if (Math.abs(distance) < SLACK) return;
        isDragging = true;
        isLive = !label.dispatchEvent(new CustomEvent(SCRUB_START, { bubbles: true, cancelable: true }));
        label.setPointerCapture(event.pointerId);
      }
      const before = input.value;
      put(input, from + Math.round(step < 1 ? distance / FINE_PIXELS : distance) * step);
      if (isLive && input.value !== before) commit();
    };
    const end = (): void => {
      label.removeEventListener("pointermove", move);
      label.removeEventListener("pointerup", end);
      label.removeEventListener("pointercancel", end);
      if (!isDragging) return;
      if (!isLive) commit();
      label.dispatchEvent(new CustomEvent(SCRUB_END, { bubbles: true }));
      // The click that ends a drag would put the cursor into the input.
      label.addEventListener("click", (event) => event.preventDefault(), { once: true });
    };
    label.addEventListener("pointermove", move);
    label.addEventListener("pointerup", end);
    label.addEventListener("pointercancel", end);
  });
}
