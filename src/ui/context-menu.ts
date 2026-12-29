// Asking for the menu of something: with the right mouse button, by holding a
// finger on it, or with the menu key.

/** Where the menu was asked for; null with the keyboard, which has no place. */
export type MenuPlace = { clientX: number; clientY: number; target: EventTarget | null } | null;

const HOLD_TIME = 480;
/** A resting finger moves this far. */
const HOLD_DISTANCE = 8;

export function attachContextMenu(element: HTMLElement, open: (place: MenuPlace) => void): void {
  let input: "mouse" | "touch" | "keyboard" = "mouse";
  let hold: { timer: number; x: number; y: number; id: number } | null = null;

  const letGo = (): void => {
    if (hold) window.clearTimeout(hold.timer);
    hold = null;
  };

  window.addEventListener("keydown", () => void (input = "keyboard"), { capture: true });
  element.addEventListener(
    "pointerdown",
    ({ pointerType, pointerId, clientX, clientY, target }) => {
      input = pointerType === "touch" ? "touch" : "mouse";
      const isSecondFinger = hold !== null;
      letGo();
      if (input !== "touch" || isSecondFinger) return;
      const timer = window.setTimeout(() => {
        letGo();
        open({ clientX, clientY, target });
      }, HOLD_TIME);
      hold = { timer, x: clientX, y: clientY, id: pointerId };
    },
    { capture: true },
  );
  window.addEventListener("pointermove", ({ pointerId, clientX, clientY }) => {
    if (hold?.id === pointerId && Math.hypot(clientX - hold.x, clientY - hold.y) > HOLD_DISTANCE) letGo();
  });
  for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, letGo);

  element.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    // Some browsers send this event for a held finger too, which is already taken care of.
    if (input !== "touch") open(input === "keyboard" ? null : event);
  });
}
