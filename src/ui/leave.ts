// Takes elements away once the transition that hides them is over.

const LONGEST = 1000;

/** Removes an element that was just closed or hidden; at once when nothing is animated. A dialog that was opened again stays. */
export function removeAfterExit(element: Element): void {
  const running = element.getAnimations?.() ?? [];
  if (running.length === 0) {
    element.remove();
    return;
  }
  const failsafe = new Promise((resolve) => setTimeout(resolve, LONGEST));
  void Promise.race([Promise.allSettled(running.map((animation) => animation.finished)), failsafe]).then(() => {
    if (!(element as Partial<HTMLDialogElement>).open) element.remove();
  });
}
