// Keeps the elements inside another one in order without taking them out.

/** Puts `desired` in order, moving only what is out of place. */
export function reconcileChildren(container: HTMLElement, desired: readonly HTMLElement[]): void {
  for (let index = 0; index < desired.length; index += 1) {
    const element = desired[index];
    const current = container.children[index];
    if (current !== element) container.insertBefore(element, current ?? null);
  }
  while (container.children.length > desired.length) container.lastElementChild?.remove();
}

export function isSameOrder(a: readonly HTMLElement[], b: readonly HTMLElement[]): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) return false;
  return true;
}
